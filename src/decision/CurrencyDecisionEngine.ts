import { RECOGNITION_THRESHOLDS as T } from '@/constants/recognition';
import { SUPPORTED_DENOMINATIONS, type DecisionInput, type RecognitionDecision } from '@/types/recognition';

const invalid = (input: DecisionInput, reason: string): RecognitionDecision => ({
  status: 'INVALID_CURRENCY_NOTE',
  finalDenomination: null,
  confidenceLevel: null,
  reasonCodes: [reason],
  needsRetake: false,
  predictionMode: input.predictionMode,
  isDemo: input.predictionMode === 'mock',
});

export class CurrencyDecisionEngine {
  decide(input: DecisionInput): RecognitionDecision {
    if (input.ml?.className === 'UNSUPPORTED_2000') return invalid(input, 'ML_UNSUPPORTED_2000');
    if (input.ocr?.unsupported2000Evidence && (input.ocr.confidenceOrNull ?? 1) >= T.unsupportedEvidence)
      return invalid(input, 'OCR_UNSUPPORTED_2000');
    if (input.gemini?.unsupported2000Evidence && input.gemini.confidence >= T.unsupportedEvidence)
      return invalid(input, 'GEMINI_UNSUPPORTED_2000');

    if (input.quality.multipleNotesLikely) return this.result(input, 'MULTIPLE_NOTES', null, null, ['MULTIPLE_NOTES'], true);
    if (!input.quality.acceptable) return this.result(input, 'INSUFFICIENT_IMAGE', null, null, input.quality.reasonCodes, true);
    if (!input.mlAvailable || !input.ml) return this.result(input, 'MODEL_UNAVAILABLE', null, null, ['ML_UNAVAILABLE'], false);
    if (input.ml.className === 'OTHER_INVALID') return this.result(input, 'NO_CURRENCY_DETECTED', null, null, ['ML_OTHER_INVALID'], false);
    if (!SUPPORTED_DENOMINATIONS.includes(input.ml.className as never))
      return this.result(input, 'PROCESSING_ERROR', null, null, ['UNEXPECTED_MODEL_CLASS'], true);

    const mlDenomination = input.ml.className;
    const ocr = input.ocr?.denominationCandidate;
    const ocrReliable = Boolean(ocr && (input.ocr?.confidenceOrNull ?? 0) >= T.ocrReliable);
    if (ocrReliable && ocr !== mlDenomination)
      return this.result(input, 'MODEL_DISAGREEMENT', null, null, ['ML_OCR_DISAGREE'], true);

    if (input.ml.probability >= T.mlHigh && (!ocrReliable || ocr === mlDenomination))
      return this.result(input, 'SUCCESS', mlDenomination, 'HIGH', ['PRIMARY_EVIDENCE_SUFFICIENT'], false);
    if (input.ml.probability >= T.mlModerate && ocrReliable && ocr === mlDenomination)
      return this.result(input, 'SUCCESS', mlDenomination, 'MODERATE', ['ML_OCR_AGREE'], false);

    return this.result(input, 'LOW_CONFIDENCE', null, 'LOW', ['PRIMARY_EVIDENCE_WEAK'], true);
  }

  private result(
    input: DecisionInput,
    status: RecognitionDecision['status'],
    finalDenomination: RecognitionDecision['finalDenomination'],
    confidenceLevel: RecognitionDecision['confidenceLevel'],
    reasonCodes: string[],
    needsRetake: boolean,
  ): RecognitionDecision {
    return { status, finalDenomination, confidenceLevel, reasonCodes, needsRetake, predictionMode: input.predictionMode, isDemo: input.predictionMode === 'mock' };
  }
}
