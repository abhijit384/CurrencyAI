import { reliableSpecimenOCR } from '@/ocr/SpecimenEvidence';
import { specimenDecision, isSpecimenDecision } from '@/security/SpecimenDecision';
import { ApiError } from '@/api/client';
import { CurrencyDecisionEngine } from '@/decision/CurrencyDecisionEngine';
import type { DecisionInput, RecognitionDecision } from '@/types/recognition';
import { unknownAcceptableQuality } from '@/camera/ImageQualityAnalyzer';
import { hasMultipleNotes } from '@/camera/MultipleNoteCheck';
import { preprocessCurrencyImage } from '@/ml/CurrencyImagePreprocessor';
import { currencyRecognitionModel, ensureCurrencyModelLoaded } from '@/ml/TFLiteCurrencyRecognitionModel';
import { createTFLiteTrace, type ScanDiagnostics } from '@/ml/TFLiteDiagnostics';
import {
  MODEL_CLASSES,
  isSupportedDenomination,
  isSuccessfulSupportedDenomination,
} from '@/types/recognition';
import type { CaptureGeometry } from '@/camera/GuideGeometry';
import type { NoteEvidence } from '@/security/SecurityTypes';
import { recognizeNoteText } from '@/ocr/OnDeviceOCRService';
import { emptyOCRResult, hasStrongOCR } from '@/ocr/OCRService';
import { requestDenominationEvidence } from '@/decision/DenominationClient';
import { denominationPresence, recoveryEligibility } from '@/decision/DenominationRecovery';
import {
  predictionSeparation,
  isDenominationAssessment,
  getAssessmentDenomination,
} from '@/decision/DenominationEvidence';
import { requestVisualSecurity } from '@/security/VisualSecurityClient';
import { applySecurityEvidence } from '@/security/SecurityDecisionEngine';
import type { ROICandidate } from '@/ml/CurrencyImagePreprocessor';

import { StaleScanError, type ScanTransaction } from './ScanLifecycle';

export async function recognizeOnDevice(
  imageUri: string,
  dimensions: { width: number | null; height: number | null },
  setStage: (stage: string) => void,
  setDiagnostics: (update: Partial<ScanDiagnostics>) => void,
  geometry: CaptureGeometry | null,
  setEvidence: (evidence: NoteEvidence) => void,
  transaction: ScanTransaction,
): Promise<RecognitionDecision> {
  const scanId = transaction.scanId;
  const trace = createTFLiteTrace(scanId);
  let quality = unknownAcceptableQuality();
  if (dimensions.width && dimensions.height && await transaction.work('noteCount', () => hasMultipleNotes(imageUri, dimensions.width!, dimensions.height!, transaction))) {
    quality = { ...quality, multipleNotesLikely:true, reasonCodes:['MULTIPLE_NOTES'] };
    return new CurrencyDecisionEngine().decide({scanId,ml:null,ocr:null,gemini:null,quality,predictionMode:'on-device',mlAvailable:true});
  }
  trace.step('01 recognition-start', {
    uri: imageUri,
    width: dimensions.width,
    height: dimensions.height,
  });
  setDiagnostics({
    modelLoaded: false,
    preprocessing: 'PENDING',
    inferenceExecuted: false,
    predictedClass: null,
    confidence: null,
    scores: null,
    inputMin: null,
    inputMax: null,
    inputMean: null,
    previewUri: null,
    error: null,
  });

  setStage('Loading recognition model');
  trace.step('02 model-load-start', { cached: currencyRecognitionModel.isLoaded });
  try {
    await transaction.work('model', () => ensureCurrencyModelLoaded());
    if (!currencyRecognitionModel.isLoaded) throw new Error('TFLITE_MODEL_NOT_USABLE');
    trace.step('03 model-load-success');
    setDiagnostics({ modelLoaded: true });
  } catch (error) {
    if (error instanceof StaleScanError) throw error;
    trace.error('model-load-failed', error);
    setDiagnostics({ error: error instanceof Error ? error.message : String(error) });
    return new CurrencyDecisionEngine().decide({
      scanId,
      ml: null,
      ocr: null,
      gemini: null,
      quality,
      predictionMode: 'on-device',
      mlAvailable: false,
    });
  }

  transaction.check('preprocess');
  transaction.update({ phase: 'PREPROCESSING' });
  setStage('Finding banknote');
  trace.step('04 preprocessing-start', {
    uri: imageUri,
    width: dimensions.width,
    height: dimensions.height,
  });
  let prepared;
  try {
    if (!geometry) throw new Error('CAPTURE_GEOMETRY_MISSING');
    prepared = await transaction.work('preprocess', () =>
      preprocessCurrencyImage(imageUri, trace, geometry!, transaction),
    );
    quality = prepared.quality;
    setDiagnostics({
      preprocessing: 'SUCCESS',
      previewUri: prepared.previewUri,
      inputMin: prepared.stats.min,
      inputMax: prepared.stats.max,
      inputMean: prepared.stats.mean,
      extraction: {
        original: dimensions,
        geometry,
        mapping: prepared.mapping,
        extracted: prepared.highResolution,
      },
      highResolutionUri: prepared.highResolution.uri,
      quality,
    });
  } catch (error) {
    trace.error('preprocessing-boundary-failed', error);
    setDiagnostics({
      preprocessing: 'FAILED',
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }

  setStage('Checking image quality');
  const allUnacceptable = prepared.candidates.every((c) => !c.quality.acceptable);
  if (allUnacceptable) {
    setEvidence({ ...prepared.highResolution, quality, ocr: null, prediction: null });
    return new CurrencyDecisionEngine().decide({
      scanId,
      ml: null,
      ocr: null,
      gemini: null,
      quality,
      predictionMode: 'on-device',
      mlAvailable: true,
    });
  }

  transaction.update({ phase: 'RECOGNIZING', denominationStatus: 'PROCESSING' });
  setStage('Recognizing denomination');
  trace.step('08 inference-start');

  // Stage 1: Evaluate primary candidate
  const primary = prepared.primaryCandidate;
  let primaryPrediction;
  try {
    primaryPrediction = await transaction.work('tflite', () =>
      currencyRecognitionModel.predict(primary.tensor),
    );
  } catch (error) {
    trace.error('inference-failed', error);
    setDiagnostics({ error: error instanceof Error ? error.message : String(error) });
    throw error;
  }

  const primaryRanked = primaryPrediction.scores
    .map((score, index) => ({ index, score }))
    .sort((a, b) => b.score - a.score);
  const primarySecond = primaryRanked[1];
  const primaryMargin = primaryPrediction.confidence - (primarySecond?.score ?? 0);

  if (__DEV__) {
    console.info('[CurrencyAI RecognitionCandidate]', {
      scanId,
      source: primary.source,
      width: primary.highResolution.width,
      height: primary.highResolution.height,
      localizationConfidence: primary.localizationConfidence,
      quality: primary.quality,
      topClass: primaryPrediction.className,
      topConfidence: primaryPrediction.confidence,
      secondClass: primarySecond ? MODEL_CLASSES[primarySecond.index] : null,
      secondConfidence: primarySecond?.score ?? null,
      margin: primaryMargin,
      ocrCandidate: null,
      ocrReliability: 'NONE',
    });
  }

  interface EvaluatedCandidate {
    candidate: ROICandidate;
    prediction: typeof primaryPrediction;
    margin: number;
    ocr: Awaited<ReturnType<typeof recognizeNoteText>>['evidence'];
  }

  const evaluatedCandidates: EvaluatedCandidate[] = [
    { candidate: primary, prediction: primaryPrediction, margin: primaryMargin, ocr: null },
  ];

  let selectedCandidate = primary;
  let selectedPrediction = primaryPrediction;
  let selectedReason = 'PRIMARY_STANDALONE_HIGH_CONFIDENCE';
  let ocrResult: Awaited<ReturnType<typeof recognizeNoteText>>['evidence'] = null;

  const isPrimarySupp = isSupportedDenomination(primaryPrediction.className);
  const isPrimaryHighConf =
    isPrimarySupp &&
    primaryPrediction.confidence >= 0.9 &&
    primaryMargin >= 0.3 &&
    primary.quality.acceptable;

  if (isPrimaryHighConf) {
    // Fast path: verify with OCR on primary crop
    setStage('Reading note details');
    const { evidence: primaryOcr, status: ocrStatus } = await transaction.work('ocr', () =>
      recognizeNoteText(primary.highResolution.uri, transaction),
    );
    evaluatedCandidates[0]!.ocr = primaryOcr;
    ocrResult = primaryOcr;
    setDiagnostics({ ocr: primaryOcr, ocrStatus });
    if (__DEV__) {
      console.info('[CurrencyAI OCR Recovery]', {
        scanId,
        candidate: primaryOcr?.denominationCandidate ?? null,
        confidence: primaryOcr?.confidenceOrNull ?? null,
        reliability: primaryOcr?.denominationEvidence?.reliability ?? 'NONE',
        rawRelevantText: primaryOcr?.denominationEvidence?.rawRelevantText ?? [],
      });
    }

    const ocrCandidate = primaryOcr?.denominationCandidate;
    const ocrConflict =
      ocrCandidate &&
      Number(ocrCandidate) !== Number(primaryPrediction.className) &&
      hasStrongOCR(primaryOcr);

    if (ocrConflict) {
      // Conflict triggers Stage 2 fallback evaluation
      selectedCandidate = null as never;
    }
  } else {
    // Primary was weak, OTHER_INVALID, or quality unacceptable -> evaluate fallback candidates
    selectedCandidate = null as never;
  }

  // Stage 2: Fallback evaluation on remaining candidates
  if (!selectedCandidate) {
    setStage('Evaluating alternative note regions');
    const remaining = prepared.candidates
      .filter((c) => c !== primary && c.quality.acceptable)
      .slice(0, 2);

    for (const cand of remaining) {
      try {
        const pred = await transaction.work('tflite', () =>
          currencyRecognitionModel.predict(cand.tensor),
        );
        const ranked = pred.scores
          .map((s, i) => ({ index: i, score: s }))
          .sort((a, b) => b.score - a.score);
        const second = ranked[1];
        const margin = pred.confidence - (second?.score ?? 0);

        if (__DEV__) {
          console.info('[CurrencyAI RecognitionCandidate]', {
            scanId,
            source: cand.source,
            width: cand.highResolution.width,
            height: cand.highResolution.height,
            localizationConfidence: cand.localizationConfidence,
            quality: cand.quality,
            topClass: pred.className,
            topConfidence: pred.confidence,
            secondClass: second ? MODEL_CLASSES[second.index] : null,
            secondConfidence: second?.score ?? null,
            margin,
            ocrCandidate: null,
            ocrReliability: 'NONE',
          });
        }

        evaluatedCandidates.push({ candidate: cand, prediction: pred, margin, ocr: null });
      } catch (candErr) {
        transaction.check('candidate-inference');
        if (__DEV__) console.warn('[CurrencyAI] Candidate inference error', { scanId }, candErr);
      }
    }

    // At most three existing candidates; evidence must belong to its own durable crop.
    setStage('Reading note details');
    for (const ec of evaluatedCandidates.slice(0, 3)) {
      if (!ec.candidate.quality.acceptable || ec.ocr) continue;
      const reading = await transaction.work('ocr', () =>
        recognizeNoteText(ec.candidate.highResolution.uri, transaction),
      );
      ec.ocr = reading.evidence;
    }

    // Multi-evidence scoring to select best candidate (Section 5)
    let bestScore = -9999;
    let bestEc = evaluatedCandidates[0]!;
    let bestReason = 'FALLBACK_SELECTION';

    for (const ec of evaluatedCandidates) {
      const fallbackOcr = ec.ocr;
      let score = 0;
      const isSupp = isSupportedDenomination(ec.prediction.className);
      if (isSupp) {
        score += 50;
        score += ec.prediction.confidence * 80;
        score += ec.margin * 40;
      } else if (ec.prediction.className === 'OTHER_INVALID') {
        score -= 80;
      }

      if (!ec.candidate.quality.acceptable) continue;
      score += 20;
      if (ec.candidate.quality.glareDetected) score -= 40;
      if (ec.candidate.quality.perspectiveAcceptable === false) score -= 40;
      if (ec.candidate.source === 'AUTO_RECTIFIED_NOTE')
        score += ec.candidate.localizationConfidence * 20;
      if (ec.candidate.source === 'AUTO_RECTIFIED_NOTE') score += 15;
      if (ec.candidate.source === 'EXPANDED_GUIDE_ROI') score += 10;

      // OCR corroboration
      if (fallbackOcr?.denominationCandidate) {
        if (Number(fallbackOcr.denominationCandidate) === Number(ec.prediction.className)) {
          score += 45;
        } else if (isSupp && hasStrongOCR(fallbackOcr)) {
          score -= 50;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestEc = ec;
        bestReason =
          ec.candidate === primary
            ? 'PRIMARY_RETAINED_AFTER_EVALUATION'
            : 'FALLBACK_CANDIDATE_OUTPERFORMED_PRIMARY';
      }
    }

    selectedCandidate = bestEc.candidate;
    selectedPrediction = bestEc.prediction;
    ocrResult = bestEc.ocr;
    // Reliable unsupported-note evidence from a viable alternative cannot be discarded by ranking.
    const veto = evaluatedCandidates.find(
      (ec) =>
        ec.candidate.quality.acceptable &&
        (ec.prediction.className === 'UNSUPPORTED_2000' ||
          ec.ocr?.denominationEvidence?.reliableDenominations.includes(2000)),
    );
    if (veto) {
      selectedCandidate = veto.candidate;
      selectedPrediction = veto.prediction;
      ocrResult = veto.ocr;
      bestReason = 'UNSUPPORTED_2000_VETO';
    }
    selectedReason = bestReason;
  }

  // Section 6: Candidate selection logging
  if (__DEV__) {
    console.info('[CurrencyAI RecognitionSelection]', {
      scanId,
      selectedSource: selectedCandidate.source,
      selectedDenomination: selectedPrediction.className,
      reason: selectedReason,
      alternatives: evaluatedCandidates.map((ec) => ({
        source: ec.candidate.source,
        topClass: ec.prediction.className,
        topConfidence: ec.prediction.confidence,
        margin: ec.margin,
      })),
    });
  }

  // Section 16: Misclassification debugging for ₹500 → ₹50
  if (
    __DEV__ &&
    (selectedPrediction.className === '50' ||
      evaluatedCandidates.some(
        (ec) => ec.prediction.className === '50' || ec.prediction.className === '500',
      ))
  ) {
    const secondClass = evaluatedCandidates
      .find((ec) => ec.candidate === selectedCandidate)
      ?.prediction.scores.map((s, i) => ({ i, s }))
      .sort((a, b) => b.s - a.s)[1];

    console.info('[CurrencyAI MisclassificationDebug]', {
      scanId,
      expectedDuringManualTest: '500', // DEV TEST LABEL ONLY, never production
      cropSource: selectedCandidate.source,
      topClass: selectedPrediction.className,
      topConfidence: selectedPrediction.confidence,
      secondClass: secondClass ? MODEL_CLASSES[secondClass.i] : null,
      secondConfidence: secondClass?.s ?? null,
      tensorMin: selectedCandidate.stats.min,
      tensorMax: selectedCandidate.stats.max,
      tensorMean: selectedCandidate.stats.mean,
      tensorShape: [1, 224, 224, 3],
      channelOrder: 'RGB',
      preprocessingRange: '0..255',
      roiWidth: selectedCandidate.highResolution.width,
      roiHeight: selectedCandidate.highResolution.height,
      noteDetectorConfidence: selectedCandidate.localizationConfidence,
      ocrCandidate: ocrResult?.denominationCandidate ?? null,
      ocrReliability: ocrResult?.denominationEvidence?.reliability ?? 'NONE',
    });
  }

  setDiagnostics({
    inferenceExecuted: true,
    predictedClass: selectedPrediction.className,
    confidence: selectedPrediction.confidence,
    scores: selectedPrediction.scores,
  });

  // Section 35: High-resolution note evidence uses the SELECTED best ROI
  const noteEvidence: NoteEvidence = {
    ...selectedCandidate.highResolution,
    quality: selectedCandidate.quality,
    ocr: ocrResult,
    prediction: selectedPrediction,
    roiSource: selectedCandidate.source,
    localizationConfidence: selectedCandidate.localizationConfidence,
  };
  const presence = denominationPresence({ ...noteEvidence, prediction: selectedPrediction });
  setDiagnostics({
    ocr: ocrResult,
    previewUri: selectedCandidate.previewUri,
    highResolutionUri: noteEvidence.uri,
    quality: selectedCandidate.quality,
    inputMin: selectedCandidate.stats.min,
    inputMax: selectedCandidate.stats.max,
    inputMean: selectedCandidate.stats.mean,
    extraction: {
      original: dimensions,
      geometry,
      source: selectedCandidate.source,
      rect: selectedCandidate.rect,
      extracted: selectedCandidate.highResolution,
    },
  });
  if (__DEV__)
    console.info('[CurrencyAI OCR Recovery]', {
      scanId,
      roiSource: selectedCandidate.source,
      detectedDenominations: ocrResult?.denominationEvidence?.detectedDenominations ?? [],
      primaryDenomination: ocrResult?.denominationCandidate ?? null,
      confidence: ocrResult?.confidenceOrNull ?? null,
      reliability: ocrResult?.denominationEvidence?.reliability ?? 'NONE',
      rawRelevantText: ocrResult?.denominationEvidence?.rawRelevantText ?? [],
      unsupported2000Evidence: ocrResult?.unsupported2000Evidence ?? false,
    });
  setEvidence(noteEvidence);

  if (__DEV__) {
    console.info('[CurrencyAI SecurityFlow] roi', {
      scanId,
      source: selectedCandidate.source,
      uriPresent: Boolean(noteEvidence.uri),
      width: noteEvidence.width,
      height: noteEvidence.height,
    });
  }

  try {
    let decision = new CurrencyDecisionEngine().decide({
      scanId,
      ml: selectedPrediction,
      ocr: ocrResult,
      gemini: null,
      quality: selectedCandidate.quality,
      predictionMode: 'on-device',
      mlAvailable: true,
      notePresenceEvidence: presence.noteDetected,
    });

    const specimenOcr = evaluatedCandidates
      .map((candidate) => candidate.ocr)
      .find(reliableSpecimenOCR);
    if (specimenOcr) decision = specimenDecision(decision, specimenOcr.specimenEvidence?.markings);
    if (!specimenOcr) {
      const hints = evaluatedCandidates
        .map((candidate) => candidate.ocr?.specimenEvidence)
        .filter((evidence) => evidence?.markings.length);
      if (hints.length)
        noteEvidence.ocr = {
          ...(ocrResult ?? emptyOCRResult()),
          specimenEvidence: {
            reliability: 'WEAK',
            markings: [...new Set(hints.flatMap((hint) => hint!.markings))],
            readings: hints.flatMap((hint) => hint!.readings),
          },
        };
    }

    // Section 33: Concise scan debug summary
    if (__DEV__) {
      const autoCand = prepared.candidates.find((c) => c.source === 'AUTO_RECTIFIED_NOTE');
      console.info('[CurrencyAI ScanDebug]', {
        scanId,
        detector: {
          found: Boolean(autoCand),
          confidence: autoCand?.localizationConfidence ?? 0,
          candidateCount: prepared.candidates.length,
        },
        primaryCrop: prepared.primaryCandidate.source,
        candidates: evaluatedCandidates.map((ec) => {
          const ranked = ec.prediction.scores.map((s, i) => ({ s, i })).sort((a, b) => b.s - a.s);
          const second = ranked[1];
          return {
            source: ec.candidate.source,
            topClass: ec.prediction.className,
            topConfidence: ec.prediction.confidence,
            secondClass: second ? MODEL_CLASSES[second.i] : null,
            secondConfidence: second?.s ?? null,
            margin: ec.margin,
            ocr: ec.ocr?.denominationCandidate ?? null,
            ocrReliability: ec.ocr?.denominationEvidence?.reliability ?? 'NONE',
          };
        }),
        selected: {
          source: selectedCandidate.source,
          denomination: selectedPrediction.className,
          reason: selectedReason,
        },
        finalStatus: decision.status,
      });
    }

    const separation = predictionSeparation(selectedPrediction);
    const selectedRanked = selectedPrediction.scores
      .map((s, i) => ({ s, i }))
      .sort((a, b) => b.s - a.s);
    const secondClassItem = selectedRanked[1];
    const secondClass = secondClassItem ? MODEL_CLASSES[secondClassItem.i] : null;
    const secondConfidence = secondClassItem?.s ?? null;
    const margin = separation?.margin ?? selectedPrediction.confidence - (secondConfidence ?? 0);
    const otherInvalidConfidence = selectedPrediction.scores[7] ?? 0;
    const unsupported2000Confidence = selectedPrediction.scores[6] ?? 0;

    const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';

    if (isDev) {
      console.info('[CurrencyAI DenominationRecovery] start', {
        scanId,
        tfliteTopClass: selectedPrediction.className,
        tfliteTopConfidence: selectedPrediction.confidence,
        tfliteSecondClass: secondClass,
        tfliteSecondConfidence: secondConfidence,
        margin,
        otherInvalidConfidence,
        unsupported2000Confidence,
        ocrCandidate: ocrResult?.denominationCandidate ?? null,
        ocrReliability: ocrResult?.denominationEvidence?.reliability ?? 'NONE',
        selectedRoiSource: selectedCandidate.source,
        imageQualityAcceptable: selectedCandidate.quality.acceptable,
      });
    }

    const {
      shouldRunSecondary,
      reason: triggerReason,
      recoveryPath,
    } = recoveryEligibility(decision, selectedPrediction, presence);

    if (isDev) {
      console.info('[CurrencyAI DenominationRecovery] eligibility', {
        scanId,
        notePresentEvidence: presence,
        recoveryPath,
        topClass: selectedPrediction.className,
        topConfidence: selectedPrediction.confidence,
        secondClass,
        secondConfidence,
        margin,
        otherInvalidConfidence,
        ocrCandidate: ocrResult?.denominationCandidate ?? null,
        ocrReliability: ocrResult?.denominationEvidence?.reliability ?? 'NONE',
        shouldRunSecondary,
        reason: triggerReason,
      });
    }
    let secondaryAssessment: DecisionInput['denominationAssessment'];

    const secondaryUnavailable = () => {
      const failureReasons = decision.reasonCodes;
      decision = new CurrencyDecisionEngine().decide({
        scanId,
        secondaryStatus: 'ANALYSIS_UNAVAILABLE',
        ml: selectedPrediction,
        ocr: ocrResult,
        gemini: null,
        quality: selectedCandidate.quality,
        predictionMode: 'on-device',
        mlAvailable: true,
        notePresenceEvidence: presence.noteDetected,
      });
      decision.reasonCodes = [
        ...new Set([...decision.reasonCodes, ...failureReasons, 'SECONDARY_ANALYSIS_UNAVAILABLE']),
      ];
      // A lost local file is still a processing error, independently of service availability.
      if (failureReasons.includes('SCAN_RESOURCE_MISSING')) {
        decision.status = 'PROCESSING_ERROR';
        decision.reasonCodes = decision.reasonCodes.filter(
          (code) => code !== 'CURRENCY_DETECTED_DENOMINATION_UNCERTAIN',
        );
      }
    };

    if (shouldRunSecondary && !isSpecimenDecision(decision)) {
      transaction.update({ phase: 'DENOMINATION_RECOVERY' });
      setStage('Identifying denomination…');
      try {
        const assessment = await transaction.work('denominationRecovery', () =>
          requestDenominationEvidence(
            noteEvidence,
            (uploadPreview) => {
              setDiagnostics({ uploadPreview });
            },
            (reasonCode) => {
              decision = { ...decision, reasonCodes: [...decision.reasonCodes, reasonCode] };
            },
            transaction,
          ),
        );
        if (assessment) {
          secondaryAssessment = assessment;
          if (isDev) {
            console.info('[CurrencyAI Decision] secondary-evidence-received', {
              scanId,
              tfliteDenomination: selectedPrediction.className,
              tfliteConfidence: selectedPrediction.confidence,
              tfliteMargin: margin,
              ocrDenomination: ocrResult?.denominationCandidate ?? null,
              ocrReliability: ocrResult?.denominationEvidence?.reliability ?? 'NONE',
              geminiDenomination: assessment.denomination ?? assessment.detected ?? null,
              geminiConfidence: assessment.confidence,
            });
          }
          setDiagnostics({ denominationAssessment: assessment });
          decision = new CurrencyDecisionEngine().decide({
            scanId,
            ml: selectedPrediction,
            ocr: ocrResult,
            gemini: null,
            quality: selectedCandidate.quality,
            predictionMode: 'on-device',
            mlAvailable: true,
            denominationAssessment: assessment,
            notePresenceEvidence: presence.noteDetected,
          });
          if (isDev) {
            console.info('[CurrencyAI Decision] fusion-result', {
              scanId,
              status: decision.status,
              decisionSource: decision.decisionSource,
              finalDenomination: decision.finalDenomination,
            });
          }
        } else {
          secondaryUnavailable();
          const recovery = transaction.timeline.findLast(
            (entry) => entry.stage === 'denominationRecovery',
          );
          if (recovery) recovery.status = 'FAILED';
        }
      } catch {
        transaction.check('denominationRecovery');
        decision.reasonCodes.push('DENOMINATION_SECONDARY_SCHEMA_ERROR');
        secondaryUnavailable();
        if (isDev)
          console.warn('[CurrencyAI DenominationRecovery] error', {
            scanId,
            reasonCode: 'DENOMINATION_SECONDARY_SCHEMA_ERROR',
          });
      }
    }

    if (isDev) {
      const assessment = isDenominationAssessment(secondaryAssessment) ? secondaryAssessment : null;
      console.info('[CurrencyAI DenominationRecovery] final', {
        scanId,
        noteDetected: presence.noteDetected,
        tfliteTopConfidence: selectedPrediction.confidence,
        secondClass,
        secondConfidence,
        margin,
        ocrReliability: ocrResult?.denominationEvidence?.reliability ?? 'NONE',
        geminiCalled: shouldRunSecondary,
        geminiConfidence: assessment?.confidence ?? null,
        tflite: selectedPrediction.className,
        ocr: ocrResult?.denominationCandidate ?? 'NONE',
        gemini: String(getAssessmentDenomination(assessment) ?? 'NONE'),
        finalDenomination: decision.finalDenomination,
        finalStatus: decision.status,
        resolutionMethod: decision.resolutionMethod ?? decision.decisionSource ?? decision.status,
      });
    }

    const isEligible = isSuccessfulSupportedDenomination(decision);
    const eligibilityReason = isEligible
      ? 'SUPPORTED_DENOMINATION_RESOLVED'
      : !decision.finalDenomination
        ? 'NO_DENOMINATION_RESOLVED'
        : !isSupportedDenomination(decision.finalDenomination)
          ? 'UNSUPPORTED_DENOMINATION'
          : 'DECISION_STATUS_NOT_SUCCESS';

    if (__DEV__) {
      console.info('[CurrencyAI SecurityFlow] eligibility', {
        scanId,
        finalStatus: decision.status,
        denomination: decision.finalDenomination ?? 'NONE',
        eligible: isEligible,
        reason: eligibilityReason,
      });
    }

    transaction.check('denomination-final');
    if (isEligible) {
      transaction.update({ phase: 'DENOMINATION_RESOLVED', denominationStatus: 'RESOLVED' });
      const preliminaryAssessment = decision.visualSecurity?.assessment;
      const preliminaryConfidence =
        decision.visualSecurity?.confidence ?? decision.securityAssessment?.confidence ?? 'HIGH';

      if (__DEV__) {
        console.info('[CurrencyAI Authenticity] preliminary', {
          scanId,
          assessment: preliminaryAssessment ?? 'NONE',
          confidence: preliminaryConfidence,
        });
      }

      const hasDefinitivePreliminary =
        isSpecimenDecision(decision) ||
        preliminaryAssessment === 'VISUALLY_CONSISTENT' ||
        preliminaryAssessment === 'SUSPICIOUS';
      if (hasDefinitivePreliminary)
        transaction.timeline.push({ stage: 'security', status: 'OK', ms: 0 });

      if (!hasDefinitivePreliminary) {
        const triggerReason =
          preliminaryAssessment === 'UNABLE_TO_VERIFY'
            ? 'PRELIMINARY_INCONCLUSIVE'
            : 'PRELIMINARY_MISSING';

        if (__DEV__) {
          console.info('[CurrencyAI Authenticity] fallback-trigger', {
            scanId,
            reason: triggerReason,
          });
          console.info('[CurrencyAI Security] automatic-analysis-start', {
            scanId,
            imagePresent: Boolean(noteEvidence.uri),
            roiDimensions: { width: noteEvidence.width, height: noteEvidence.height },
            mimeType: 'image/jpeg',
            trigger: triggerReason,
          });
        }

        const previousVisualSecurity = decision.visualSecurity;
        const previousSecurityAssessment = decision.securityAssessment;

        setStage('Analyzing visible security features…');
        decision = {
          ...decision,
          visualSecurity: {
            status: 'PROCESSING',
            assessment: 'PROCESSING',
            message: 'Analyzing visible security features…',
            features: [],
          },
        };

        try {
          const securityEvidence = await transaction.work('security', () =>
            requestVisualSecurity(
              noteEvidence,
              null,
              (uploadPreview) => {
                setDiagnostics({ uploadPreview });
              },
              decision,
              transaction,
            ),
          );

          if (securityEvidence) {
            decision = applySecurityEvidence(decision, securityEvidence, scanId);
            if (__DEV__) {
              console.info('[CurrencyAI Authenticity] dedicated-result', {
                scanId,
                assessment: decision.visualSecurity?.assessment ?? 'UNABLE_TO_VERIFY',
                confidence: decision.visualSecurity?.confidence ?? 'HIGH',
                observationsCount: decision.visualSecurity?.observations?.length ?? 0,
                suspiciousObservationsCount:
                  decision.visualSecurity?.suspiciousObservations?.length ?? 0,
                limitationsCount: decision.visualSecurity?.limitations?.length ?? 0,
              });
            }
          }
        } catch (secErr) {
          transaction.check('security');
          let reasonCode = 'SECURITY_BACKEND_UNREACHABLE';
          if (secErr instanceof Error && secErr.message === 'SCAN_RESOURCE_MISSING')
            reasonCode = 'SCAN_RESOURCE_MISSING';
          if (secErr instanceof ApiError) {
            if (secErr.code === 'TIMEOUT') reasonCode = 'SECURITY_TIMEOUT';
            else if (secErr.code === 'INVALID_RESPONSE') reasonCode = 'SECURITY_SCHEMA_ERROR';
            else if (secErr.status === 429) reasonCode = 'SECURITY_RATE_LIMITED';
            else if (secErr.status === 400) reasonCode = 'SECURITY_REQUEST_VALIDATION_FAILED';
            else if (secErr.status === 401 || secErr.status === 403)
              reasonCode = 'SECURITY_HTTP_ERROR';
            else if (secErr.status === 503)
              reasonCode = secErr.serverCode ?? 'GEMINI_API_UNAVAILABLE';
            else reasonCode = 'SECURITY_HTTP_ERROR';
          } else if (secErr instanceof Error && secErr.message.includes('ENCODING')) {
            reasonCode = 'SECURITY_IMAGE_ENCODING_FAILED';
          }

          if (__DEV__) {
            console.warn('[CurrencyAI Security] dedicated-analysis-failed', {
              scanId,
              reasonCode,
              error: secErr instanceof Error ? secErr.message : String(secErr),
            });
          }

          // Section 17 & 18: Preserve existing valid security assessment (e.g. UNABLE_TO_VERIFY)
          // on optional dedicated request failure
          if (
            previousVisualSecurity &&
            (previousVisualSecurity.assessment === 'VISUALLY_CONSISTENT' ||
              previousVisualSecurity.assessment === 'SUSPICIOUS' ||
              previousVisualSecurity.assessment === 'UNABLE_TO_VERIFY')
          ) {
            decision = {
              ...decision,
              visualSecurity: previousVisualSecurity,
              securityAssessment: previousSecurityAssessment,
            };
          } else {
            decision = {
              ...decision,
              visualSecurity: {
                status: 'ANALYSIS_UNAVAILABLE',
                reasonCode,
                message: 'Visual security analysis could not be completed.',
                features: [],
              },
            };
          }
        }
      }

      const finalUserFacingStatus = isSpecimenDecision(decision)
        ? 'SPECIMEN'
        : decision.visualSecurity?.status === 'PROCESSING'
          ? 'ANALYZING…'
          : decision.visualSecurity?.assessment === 'VISUALLY_CONSISTENT'
            ? 'REAL'
            : decision.visualSecurity?.assessment === 'SUSPICIOUS'
              ? 'FAKE'
              : decision.visualSecurity?.assessment === 'UNABLE_TO_VERIFY'
                ? 'UNABLE TO VERIFY'
                : 'ANALYSIS UNAVAILABLE';

      if (__DEV__) {
        console.info('[CurrencyAI Authenticity] final', {
          scanId,
          userFacingStatus: finalUserFacingStatus,
          internalAssessment: decision.visualSecurity?.assessment ?? 'ANALYSIS_UNAVAILABLE',
          confidence: decision.visualSecurity?.confidence ?? 'HIGH',
        });
      }
    }

    if (__DEV__)
      console.info('[CurrencyAI Specimen Detection]', {
        scanId,
        localOcrSpecimen: Boolean(specimenOcr),
        localOcrReliability:
          specimenOcr?.specimenEvidence?.reliability ??
          ocrResult?.specimenEvidence?.reliability ??
          'NONE',
        geminiDocumentType: decision.visualSecurity.documentType ?? null,
        finalSpecimenDecision: isSpecimenDecision(decision),
      });
    setDiagnostics({
      selectedRoiSource: selectedCandidate.source,
      secondClass,
      secondConfidence,
      margin,
      decisionSource: decision.decisionSource,
    });

    if (__DEV__) {
      const assessment = isDenominationAssessment(decision.secondaryDenominationEvidence)
        ? decision.secondaryDenominationEvidence
        : null;
      console.info('[CurrencyAI PhysicalEvaluation]', {
        scanId,
        cropSource: selectedCandidate.source,
        topClass: selectedPrediction.className,
        topConfidence: selectedPrediction.confidence,
        secondClass,
        secondConfidence,
        margin,
        scores: selectedPrediction.scores,
        ocrCandidate: ocrResult?.denominationCandidate ?? null,
        ocrReliability: ocrResult?.denominationEvidence?.reliability ?? 'NONE',
        geminiDenomination: assessment
          ? (assessment.denomination ?? assessment.detected ?? null)
          : null,
        geminiConfidence: assessment?.confidence ?? null,
        finalStatus: decision.status,
        finalDenomination: decision.finalDenomination,
        decisionSource: decision.decisionSource,
        quality: selectedCandidate.quality,
        roiDimensions: {
          width: selectedCandidate.highResolution.width,
          height: selectedCandidate.highResolution.height,
        },
      });
    }

    trace.step('10 decision-success', {
      status: decision.status,
      denomination: decision.finalDenomination,
    });
    transaction.check('recognition-result');
    return decision;
  } catch (error) {
    trace.error('decision-failed', error);
    setDiagnostics({ error: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}
