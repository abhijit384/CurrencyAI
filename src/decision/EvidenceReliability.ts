import { RECOGNITION_THRESHOLDS } from '@/constants/recognition';
import { hasStrongOCR } from '@/ocr/OCRService';
import type { ModelPrediction, OCRResult } from '@/types/recognition';
import { predictionSeparation } from './DenominationEvidence';

/** A label from parsing numerals is insufficient: the readings must be proven reliable. */
export function isReliableOcrConflict(ocr: OCRResult | null, denomination: number): boolean {
  const evidence = ocr?.denominationEvidence;
  if (evidence?.reliability === 'CONFLICTING') {
    const reliable = new Set(evidence.reliableDenominations);
    return (
      reliable.size > 1 &&
      [...reliable].every((value) => evidence.detectedDenominations.includes(value))
    );
  }
  return hasStrongOCR(ocr) && Number(ocr?.denominationCandidate) !== denomination;
}

/** Below the standalone threshold the top class is a hypothesis, not an independent veto. */
export function isReliableLocalConflict(ml: ModelPrediction | null, denomination: number): boolean {
  return Boolean(
    ml &&
    predictionSeparation(ml) &&
    ml.confidence >= RECOGNITION_THRESHOLDS.mlAcceptance &&
    Number(ml.className) !== denomination,
  );
}
