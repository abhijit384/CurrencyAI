import {
  isSupportedDenomination,
  type ImageQualityResult,
  type ModelPrediction,
  type OCRResult,
  type RecognitionDecision,
  isSuccessfulSupportedDenomination,
} from '@/types/recognition';
import { CONSENSUS_THRESHOLDS as C } from '@/constants/recognition';
import { hasStrongOCR } from '@/ocr/OCRService';
import { predictionSeparation } from './DenominationEvidence';

/** Eligibility signals, not a calibrated currency-presence probability. Guide confidence is not a detector score. */
export function denominationPresence(input: {
  prediction: ModelPrediction | null;
  ocr: OCRResult | null;
  quality: ImageQualityResult;
  roiSource?: string;
  width: number;
  height: number;
  localizationConfidence?: number;
}) {
  const { prediction: ml, ocr, quality } = input;
  const separation = predictionSeparation(ml);
  const supportedMass = ml?.scores.slice(0, 6).reduce((sum, score) => sum + score, 0) ?? 0;
  const invalidScore = ml?.scores[7] ?? 1;
  const reliable2000 =
    ml?.className === 'UNSUPPORTED_2000' ||
    Boolean(ocr?.denominationEvidence?.reliableDenominations.includes(2000)) ||
    Boolean(ocr?.unsupported2000Evidence && (ocr.confidenceOrNull ?? 0) >= 0.8);
  const plausibleROI =
    ['AUTO_RECTIFIED_NOTE', 'GUIDE_ROI', 'EXPANDED_GUIDE_ROI', 'DETECTED_BOUNDING_REGION'].includes(
      input.roiSource ?? '',
    ) &&
    Math.min(input.width, input.height) >= 224 &&
    Math.max(input.width, input.height) > 224;
  const usable =
    quality.acceptable &&
    !quality.multipleNotesLikely &&
    !quality.glareDetected &&
    quality.perspectiveAcceptable !== false;
  const localized =
    input.roiSource === 'AUTO_RECTIFIED_NOTE' && (input.localizationConfidence ?? 0) >= 0.7;
  const contextualOCR = hasStrongOCR(ocr);
  const supportedTop = Boolean(ml && isSupportedDenomination(ml.className));
  // A guide is not proof of a banknote: require very low invalid mass and broad supported mass without independent context.
  const noteDetected = Boolean(
    separation &&
    plausibleROI &&
    usable &&
    !reliable2000 &&
    supportedTop &&
    invalidScore < 0.15 &&
    supportedMass >= 0.65 &&
    (localized || contextualOCR || (supportedMass >= 0.9 && invalidScore < 0.02)),
  );
  return {
    noteDetected,
    plausibleROI,
    usable,
    localized,
    contextualOCR,
    reliable2000,
    supportedMass,
    invalidScore,
  };
}

export function recoveryEligibility(
  decision: RecognitionDecision,
  prediction: ModelPrediction,
  presence: ReturnType<typeof denominationPresence>,
) {
  const separation = predictionSeparation(prediction);
  const resolved =
    isSuccessfulSupportedDenomination(decision) || decision.status === 'INVALID_CURRENCY_NOTE';
  const near =
    prediction.confidence >= C.mlNearThreshold && (separation?.margin ?? 0) >= C.mlStrongMargin;
  const moderate =
    prediction.confidence >= C.mlMinimum && (separation?.margin ?? 0) >= C.minimumMargin;
  const disagreement = decision.status === 'MODEL_DISAGREEMENT';
  const shouldRunSecondary =
    !resolved &&
    !presence.reliable2000 &&
    presence.usable &&
    presence.plausibleROI &&
    isSupportedDenomination(prediction.className) &&
    Boolean(separation) &&
    (near || moderate || disagreement || presence.noteDetected);
  const reason = !shouldRunSecondary
    ? resolved
      ? 'ALREADY_RESOLVED'
      : presence.reliable2000
        ? 'UNSUPPORTED_2000_VETO'
        : 'INSUFFICIENT_NOTE_EVIDENCE'
    : near
      ? 'NEAR_THRESHOLD_CONSENSUS'
      : disagreement
        ? 'MODEL_DISAGREEMENT'
        : moderate
          ? 'MODERATE_ML_CONSENSUS'
          : 'LOW_CONFIDENCE_SUPPORTED_NOTE';
  return {
    shouldRunSecondary,
    reason,
    recoveryPath:
      reason === 'LOW_CONFIDENCE_SUPPORTED_NOTE'
        ? 'LOW_CONFIDENCE_DENOMINATION_RECOVERY'
        : 'EXISTING_CONSENSUS',
  };
}
