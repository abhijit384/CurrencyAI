import { specimenDecision } from '@/security/SpecimenDecision';
import { reliableSpecimenOCR } from '@/ocr/SpecimenEvidence';
import { RECOGNITION_THRESHOLDS as T } from '@/constants/recognition';
import { CONSENSUS_THRESHOLDS, type ConsensusThresholds } from '@/constants/recognition';
import { hasStrongOCR } from '@/ocr/OCRService';
import { isReliableLocalConflict, isReliableOcrConflict } from './EvidenceReliability';
import {
  isDenominationAssessment,
  predictionSeparation,
  getAssessmentDenomination,
  getAssessmentEvidence,
} from './DenominationEvidence';
import {
  isSupportedDenomination,
  type DecisionInput,
  type RecognitionDecision,
  type DecisionSource,
} from '@/types/recognition';
import { SuspiciousNoteAnalysisService } from '@/services/SuspiciousNoteAnalysisService';

const securityAnalysis = new SuspiciousNoteAnalysisService();

const invalid = (input: DecisionInput, reason: string): RecognitionDecision => ({
  status: 'INVALID_CURRENCY_NOTE',
  finalDenomination: null,
  confidenceLevel: null,
  reasonCodes: [reason],
  needsRetake: false,
  predictionMode: input.predictionMode,
  isDemo: input.predictionMode === 'mock',
  visualSecurity: securityAnalysis.unavailable(),
  decisionSource: 'MODEL_DISAGREEMENT',
});

export class CurrencyDecisionEngine {
  private readonly consensus: ConsensusThresholds;

  constructor(
    overrides: Partial<
      Pick<
        ConsensusThresholds,
        | 'mlMinimum'
        | 'minimumMargin'
        | 'mlNearThreshold'
        | 'mlStrongMargin'
        | 'geminiAlternativeMinimum'
        | 'geminiMinimumVisibleFacts'
      >
    > = {},
  ) {
    this.consensus = { ...CONSENSUS_THRESHOLDS, ...overrides };
    if (
      Object.values(this.consensus).some((v) => !Number.isFinite(v) || v < 0) ||
      this.consensus.mlMinimum > 1 ||
      this.consensus.minimumMargin > 1 ||
      this.consensus.mlNearThreshold > 1 ||
      this.consensus.mlStrongMargin > 1 ||
      this.consensus.geminiAlternativeMinimum > 1 ||
      !Number.isInteger(this.consensus.geminiMinimumVisibleFacts) ||
      this.consensus.geminiMinimumVisibleFacts < 2
    ) {
      throw new Error('INVALID_CONSENSUS_CONFIG');
    }
  }

  decide(input: DecisionInput): RecognitionDecision {
    const decision = this.evaluate(input);
    const assessment = isDenominationAssessment(input.denominationAssessment)
      ? input.denominationAssessment
      : null;
    const denomination = getAssessmentDenomination(assessment);
    const weakOcrConflict = Boolean(
      input.ocr?.denominationCandidate &&
      denomination !== null &&
      Number(input.ocr.denominationCandidate) !== denomination &&
      !isReliableOcrConflict(input.ocr, denomination),
    );
    if (weakOcrConflict) decision.reasonCodes.push('WEAK_OCR_NON_VETO_CONFLICT');
    // Retain valid secondary evidence even when the final decision is unresolved.
    if (assessment) decision.secondaryDenominationEvidence = assessment;
    decision.scanId = input.scanId;
    if (input.scanId)
      console.info('[CurrencyAI Fusion]', {
        scanId: input.scanId,
        tflite: {
          denomination: input.ml?.className ?? null,
          confidence: input.ml?.confidence ?? null,
          margin: input.ml ? (predictionSeparation(input.ml)?.margin ?? null) : null,
        },
        ocr: {
          denomination: input.ocr?.denominationCandidate ?? null,
          reliability:
            input.ocr?.denominationEvidence?.reliability ??
            (hasStrongOCR(input.ocr)
              ? 'STRONG'
              : input.ocr?.denominationCandidate
                ? 'WEAK'
                : 'NONE'),
          confidence: input.ocr?.confidenceOrNull ?? null,
        },
        gemini: {
          denomination,
          confidence: assessment?.confidence ?? null,
          status: assessment ? 'OK' : (input.secondaryStatus ?? 'NOT_REQUESTED'),
          evidence: getAssessmentEvidence(assessment),
        },
        reliableConflict: decision.status === 'MODEL_DISAGREEMENT',
        finalDenomination: decision.finalDenomination,
        finalStatus: decision.status,
        resolutionMethod:
          decision.resolutionMethod ??
          (weakOcrConflict && decision.decisionSource === 'TFLITE_GEMINI_CONSENSUS'
            ? 'TFLITE_GEMINI_WITH_WEAK_OCR_NON_VETO'
            : decision.decisionSource),
        unsupported2000Veto: decision.status === 'INVALID_CURRENCY_NOTE',
        quality: input.quality,
      });
    return decision;
  }

  private evaluate(input: DecisionInput): RecognitionDecision {
    // 1. Priority ₹2000 safety veto
    if (input.ml?.className === 'UNSUPPORTED_2000') return invalid(input, 'ML_UNSUPPORTED_2000');
    if (
      input.ocr?.unsupported2000Evidence &&
      ((input.ocr.confidenceOrNull ?? 0) >= T.unsupportedEvidence ||
        input.ocr.denominationEvidence?.reliableDenominations.includes(2000))
    ) {
      return invalid(input, 'OCR_UNSUPPORTED_2000');
    }
    if (input.gemini?.unsupported2000Evidence && input.gemini.confidence >= T.unsupportedEvidence) {
      return invalid(input, 'GEMINI_UNSUPPORTED_2000');
    }

    const assessment = isDenominationAssessment(input.denominationAssessment)
      ? input.denominationAssessment
      : null;
    const geminiDenom = getAssessmentDenomination(assessment);
    const geminiEvidenceList = getAssessmentEvidence(assessment);
    const geminiEvidenceCount = new Set(geminiEvidenceList.map((s) => s.trim().toLowerCase())).size;
    const geminiHigh =
      assessment?.confidence === 'HIGH' &&
      geminiDenom !== null &&
      geminiEvidenceCount >= this.consensus.geminiMinimumVisibleFacts;

    if (geminiHigh && geminiDenom === 2000) {
      return invalid(input, 'SECONDARY_DENOMINATION_UNSUPPORTED_2000');
    }

    // 2. Image quality and note presence
    if (input.quality.multipleNotesLikely) {
      return this.result(
        input,
        'MULTIPLE_NOTES',
        null,
        null,
        ['MULTIPLE_NOTES'],
        true,
        'INSUFFICIENT_EVIDENCE',
      );
    }
    if (!input.quality.acceptable) {
      return this.result(
        input,
        'INSUFFICIENT_IMAGE',
        null,
        null,
        input.quality.reasonCodes,
        true,
        'INSUFFICIENT_EVIDENCE',
      );
    }
    if (!input.mlAvailable || !input.ml) {
      return this.result(
        input,
        'MODEL_UNAVAILABLE',
        null,
        null,
        ['ML_UNAVAILABLE'],
        false,
        'INSUFFICIENT_EVIDENCE',
      );
    }
    if (input.ml.className === 'OTHER_INVALID') {
      return this.result(
        input,
        'NO_CURRENCY_DETECTED',
        null,
        null,
        ['ML_OTHER_INVALID', 'TFLITE_OTHER_INVALID', ...(input.quality.reasonCodes ?? [])],
        false,
        'INSUFFICIENT_EVIDENCE',
      );
    }
    if (!isSupportedDenomination(input.ml.className)) {
      return this.result(
        input,
        'PROCESSING_ERROR',
        null,
        null,
        ['UNEXPECTED_MODEL_CLASS'],
        true,
        'INSUFFICIENT_EVIDENCE',
      );
    }

    const mlDenomination = input.ml.className;
    const ocr = input.ocr?.denominationCandidate;
    const strongOCR = hasStrongOCR(input.ocr);
    const ocrConflict = isReliableOcrConflict(input.ocr, Number(mlDenomination));
    const ocrReliable = strongOCR || ocrConflict;

    const separation = predictionSeparation(input.ml);

    // 3. Only independently reliable evidence can contradict a HIGH secondary result.
    if (
      geminiHigh &&
      (isReliableLocalConflict(input.ml, geminiDenom!) ||
        isReliableOcrConflict(input.ocr, geminiDenom!))
    ) {
      return this.result(
        input,
        'MODEL_DISAGREEMENT',
        null,
        null,
        ['SECONDARY_DENOMINATION_DISAGREES'],
        true,
        'DISAGREEMENT',
      );
    }

    // 4. Strong/Reliable OCR disagrees with primary classification
    if (ocrConflict) {
      // Explicit override rule: weak ML + strong OCR + Gemini HIGH confirming OCR
      if (
        strongOCR &&
        ocr &&
        separation &&
        !input.quality.glareDetected &&
        input.ml.confidence < T.mlAcceptance &&
        input.notePresenceEvidence !== false &&
        geminiHigh &&
        geminiDenom === Number(ocr) &&
        (assessment?.visibleNumeral === undefined || assessment?.visibleNumeral === ocr)
      ) {
        return {
          ...this.result(
            input,
            'SUCCESS_BY_MULTI_EVIDENCE',
            ocr,
            'MODERATE',
            ['OCR_GEMINI_OVERRIDE_WEAK_ML'],
            false,
            'MULTI_EVIDENCE',
          ),
          secondaryDenominationEvidence: assessment ?? undefined,
          resolutionMethod: 'LOW_CONFIDENCE_MULTI_EVIDENCE',
        };
      }
      return this.result(
        input,
        'MODEL_DISAGREEMENT',
        null,
        null,
        ['ML_OCR_DISAGREE'],
        true,
        'DISAGREEMENT',
      );
    }

    // 5. PATH A: Strong Standalone TFLite (>= 0.90)
    if (input.ml.confidence >= T.mlAcceptance && (!ocrReliable || ocr === mlDenomination)) {
      const allThreeAgree =
        strongOCR && ocr === mlDenomination && geminiHigh && geminiDenom === Number(mlDenomination);
      return this.result(
        input,
        'SUCCESS',
        mlDenomination,
        'HIGH',
        ['PRIMARY_EVIDENCE_SUFFICIENT'],
        false,
        allThreeAgree ? 'THREE_WAY_CONSENSUS' : 'TFLITE_HIGH_CONFIDENCE',
      );
    }

    // 6. PATH B: TFLite + OCR Consensus (>= 0.55, margin >= 0.15)
    if (
      strongOCR &&
      ocr === mlDenomination &&
      separation &&
      input.ml.confidence >= this.consensus.mlMinimum &&
      separation.margin >= this.consensus.minimumMargin &&
      !input.quality.glareDetected
    ) {
      const allThreeAgree = geminiHigh && geminiDenom === Number(mlDenomination);
      return this.result(
        input,
        allThreeAgree ? 'SUCCESS_BY_MULTI_EVIDENCE' : 'SUCCESS_BY_CONSENSUS',
        mlDenomination,
        'MODERATE',
        allThreeAgree ? ['THREE_WAY_EVIDENCE_CONSENSUS'] : ['LOCAL_ML_OCR_CONSENSUS'],
        false,
        allThreeAgree ? 'THREE_WAY_CONSENSUS' : 'TFLITE_OCR_CONSENSUS',
      );
    }

    // 7. PATH C: Moderate / Near-Threshold TFLite + Gemini Agreement (>= 0.55, margin >= 0.15)
    if (
      separation &&
      input.ml.confidence >= this.consensus.mlMinimum &&
      separation.margin >= this.consensus.minimumMargin &&
      !input.quality.glareDetected &&
      (!ocrReliable || ocr === mlDenomination) &&
      geminiHigh &&
      geminiDenom === Number(mlDenomination)
    ) {
      const threeWay = strongOCR && ocr === mlDenomination;
      const nearThreshold =
        input.ml.confidence >= this.consensus.mlNearThreshold &&
        separation.margin >= this.consensus.mlStrongMargin;
      return {
        ...this.result(
          input,
          'SUCCESS_BY_MULTI_EVIDENCE',
          mlDenomination,
          nearThreshold ? 'HIGH' : 'MODERATE',
          nearThreshold ? ['NEAR_THRESHOLD_GEMINI_CONSENSUS'] : ['MODERATE_ML_GEMINI_CONSENSUS'],
          false,
          threeWay ? 'THREE_WAY_CONSENSUS' : 'TFLITE_GEMINI_CONSENSUS',
        ),
        secondaryDenominationEvidence: assessment ?? undefined,
      };
    }

    // 7b. PATH D: Low-Confidence Recovery via Multi-Evidence Consensus
    // When TFLite is uncertain (< 0.55 or low margin), but note presence is evident,
    // and secondary evidence confirms the denomination:
    // (a) Dual / Three-Way Secondary Consensus: OCR and Gemini HIGH both agree on the same denomination
    // (b) TFLite top class + Gemini HIGH agreement with evident note presence and no conflicting OCR
    const supportedMass = input.ml.scores.slice(0, 6).reduce((a, b) => a + b, 0);
    const otherInvalidScore = input.ml.scores[7] ?? 0;
    const isCurrencyPresent =
      input.notePresenceEvidence ?? (supportedMass >= 0.65 && otherInvalidScore < 0.2);

    // Case (a): OCR supports HIGH Gemini; weak readings support but never veto.
    if (
      (strongOCR || input.ocr?.denominationEvidence?.reliability === 'WEAK') &&
      (strongOCR || ocr !== mlDenomination) &&
      ocr &&
      geminiHigh &&
      geminiDenom === Number(ocr) &&
      !isReliableLocalConflict(input.ml, geminiDenom!) &&
      !isReliableOcrConflict(input.ocr, geminiDenom!) &&
      separation &&
      isCurrencyPresent &&
      !input.quality.glareDetected
    ) {
      const tfliteAgrees = mlDenomination === ocr && strongOCR;
      return {
        ...this.result(
          input,
          'SUCCESS_BY_MULTI_EVIDENCE',
          ocr,
          'MODERATE',
          tfliteAgrees
            ? ['THREE_WAY_EVIDENCE_CONSENSUS', 'LOW_CONFIDENCE_RECOVERY_CONSENSUS']
            : ['OCR_GEMINI_CONSENSUS_MULTI_EVIDENCE'],
          false,
          tfliteAgrees ? 'THREE_WAY_CONSENSUS' : 'MULTI_EVIDENCE',
        ),
        secondaryDenominationEvidence: assessment ?? undefined,
        resolutionMethod: strongOCR
          ? 'LOW_CONFIDENCE_MULTI_EVIDENCE'
          : 'OCR_GEMINI_WITH_UNCERTAIN_TFLITE',
      };
    }

    // Case (b): Weak TFLite top class + Gemini HIGH agreement without conflicting OCR
    if (
      geminiHigh &&
      geminiDenom === Number(mlDenomination) &&
      separation &&
      isCurrencyPresent &&
      (!ocrReliable || ocr === mlDenomination) &&
      !input.quality.glareDetected
    ) {
      const ocrAgrees = strongOCR && ocr === mlDenomination;
      return {
        ...this.result(
          input,
          'SUCCESS_BY_MULTI_EVIDENCE',
          mlDenomination,
          'MODERATE',
          ocrAgrees
            ? ['THREE_WAY_EVIDENCE_CONSENSUS', 'LOW_CONFIDENCE_RECOVERY_CONSENSUS']
            : ['TFLITE_GEMINI_LOW_CONFIDENCE_RECOVERY', 'LOW_CONFIDENCE_TFLITE_GEMINI_CONSENSUS'],
          false,
          ocrAgrees ? 'THREE_WAY_CONSENSUS' : 'TFLITE_GEMINI_CONSENSUS',
        ),
        secondaryDenominationEvidence: assessment ?? undefined,
        resolutionMethod:
          strongOCR && ocrAgrees
            ? 'LOW_CONFIDENCE_MULTI_EVIDENCE'
            : 'LOW_CONFIDENCE_TFLITE_GEMINI_CONSENSUS',
      };
    }

    // 8. Low Confidence Fallback
    return this.result(
      input,
      'LOW_CONFIDENCE',
      null,
      'LOW',
      isCurrencyPresent
        ? ['CURRENCY_DETECTED_DENOMINATION_UNCERTAIN', 'PRIMARY_EVIDENCE_WEAK']
        : ['PRIMARY_EVIDENCE_WEAK'],
      true,
      'INSUFFICIENT_EVIDENCE',
    );
  }

  private result(
    input: DecisionInput,
    status: RecognitionDecision['status'],
    finalDenomination: RecognitionDecision['finalDenomination'],
    confidenceLevel: RecognitionDecision['confidenceLevel'],
    reasonCodes: string[],
    needsRetake: boolean,
    decisionSource?: DecisionSource,
  ): RecognitionDecision {
    let visualSecurity = securityAnalysis.analyze(input, finalDenomination);
    const assessment = isDenominationAssessment(input.denominationAssessment)
      ? input.denominationAssessment
      : null;
    const sourceSecurity = assessment?.securityAssessment;
    const sec =
      sourceSecurity?.documentType === 'UNKNOWN'
        ? { ...sourceSecurity, assessment: 'UNABLE_TO_VERIFY' as const }
        : sourceSecurity;

    if (sec && finalDenomination) {
      const denomNum = finalDenomination;
      const message =
        sec.assessment === 'VISUALLY_CONSISTENT'
          ? `The visible features are consistent with the expected ₹${denomNum} note design.`
          : sec.assessment === 'SUSPICIOUS'
            ? `Some visible features do not match the expected ₹${denomNum} note design. Verify this note before accepting it.`
            : 'Not enough security features were visible in this scan.';

      visualSecurity = {
        documentType: sec.documentType,
        assessment: sec.assessment,
        confidence: sec.confidence ?? 'HIGH',
        status:
          sec.assessment === 'VISUALLY_CONSISTENT'
            ? 'NO_OBVIOUS_ANOMALY'
            : sec.assessment === 'SUSPICIOUS'
              ? 'NEEDS_FURTHER_CHECK'
              : 'INSUFFICIENT_IMAGE',
        message,
        features: (sec.observations ?? []).map((obs: string, idx: number) => ({
          id: `feature_${idx}`,
          label: `Observation ${idx + 1}`,
          status: sec.assessment === 'VISUALLY_CONSISTENT' ? 'CONSISTENT' : 'REQUIRES_CHECK',
          detail: obs,
        })),
        observations: sec.observations,
        suspiciousObservations: sec.suspiciousObservations,
        limitations: sec.limitations,
      };
    }

    const result: RecognitionDecision = {
      status,
      finalDenomination,
      confidenceLevel,
      reasonCodes,
      needsRetake,
      decisionSource,
      predictionMode: input.predictionMode,
      isDemo: input.predictionMode === 'mock',
      visualSecurity,
      securityAssessment: sec,
    };
    return reliableSpecimenOCR(input.ocr) ||
      sec?.documentType === 'SPECIMEN_OR_SAMPLE' ||
      sec?.assessment === 'SPECIMEN_OR_SAMPLE'
      ? specimenDecision(result, input.ocr?.specimenEvidence?.markings)
      : result;
  }
}
