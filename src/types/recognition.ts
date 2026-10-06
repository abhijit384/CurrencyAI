export const SUPPORTED_DENOMINATIONS = ['10', '20', '50', '100', '200', '500'] as const;
export const MODEL_CLASSES = [
  ...SUPPORTED_DENOMINATIONS,
  'UNSUPPORTED_2000',
  'OTHER_INVALID',
] as const;

export type SupportedDenomination = (typeof SUPPORTED_DENOMINATIONS)[number];
export function isSupportedDenomination(value: unknown): value is SupportedDenomination {
  if (typeof value === 'number') {
    return (SUPPORTED_DENOMINATIONS as readonly string[]).includes(String(value));
  }
  return (
    typeof value === 'string' && (SUPPORTED_DENOMINATIONS as readonly string[]).includes(value)
  );
}
export type ModelClass = (typeof MODEL_CLASSES)[number];
export type PredictionMode = 'on-device' | 'backend' | 'mock';
export type ConfidenceLevel = 'HIGH' | 'MODERATE' | 'LOW' | null;
export type RecognitionStatus =
  | 'SUCCESS'
  | 'SUCCESS_BY_CONSENSUS'
  | 'SUCCESS_BY_MULTI_EVIDENCE'
  | 'LOW_CONFIDENCE'
  | 'MODEL_DISAGREEMENT'
  | 'INSUFFICIENT_IMAGE'
  | 'NO_CURRENCY_DETECTED'
  | 'MULTIPLE_NOTES'
  | 'INVALID_CURRENCY_NOTE'
  | 'MODEL_UNAVAILABLE'
  | 'ANALYSIS_UNAVAILABLE'
  | 'PROCESSING_ERROR';

export interface ModelPrediction {
  classIndex: number;
  className: ModelClass;
  confidence: number;
  scores: number[];
  modelVersion: string;
}

export interface DenominationEvidenceToken {
  raw: string;
  normalized: string;
  type: 'NUMERAL' | 'WORD' | 'SYMBOL_NUMERAL';
  confidence?: number | null;
}

export type DocumentType = 'NORMAL_BANKNOTE' | 'SPECIMEN_OR_SAMPLE' | 'UNKNOWN';
export interface OCRResult {
  specimenEvidence?: import('@/ocr/SpecimenEvidence').SpecimenEvidence;
  rawText: string;
  detectedNumerals: string[];
  denominationCandidate: SupportedDenomination | null;
  confidenceOrNull: number | null;
  unsupported2000Evidence: boolean;
  denominationEvidence?: {
    detectedDenominations: number[];
    primaryDenomination: number | null;
    reliability: 'STRONG' | 'WEAK' | 'CONFLICTING' | 'NONE';
    confidence?: number | null;
    evidence?: DenominationEvidenceToken[];
    reliableDenominations: number[];
    rawRelevantText: string[];
    reasonCodes: string[];
  };
}

export interface VisualSecurityAssessmentResult {
  documentType?: DocumentType;
  assessment: 'VISUALLY_CONSISTENT' | 'SUSPICIOUS' | 'UNABLE_TO_VERIFY' | 'SPECIMEN_OR_SAMPLE';
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
  observations?: string[];
  suspiciousObservations?: string[];
  limitations?: string[];
}

export interface DenominationAssessment {
  denomination?: number | null;
  detected?: number | null;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  visibleNumeral?: string | null;
  evidence?: string[];
  visibleEvidence?: string[];
  securityAssessment?: VisualSecurityAssessmentResult;
}
export type DecisionSource =
  | 'TFLITE_HIGH_CONFIDENCE'
  | 'TFLITE_OCR_CONSENSUS'
  | 'TFLITE_GEMINI_CONSENSUS'
  | 'THREE_WAY_CONSENSUS'
  | 'MODEL_DISAGREEMENT'
  | 'INSUFFICIENT_EVIDENCE'
  | 'MULTI_EVIDENCE'
  | 'DISAGREEMENT';
export function isSuccessfulSupportedDenomination(
  decision: RecognitionDecision | null | undefined,
): boolean {
  return Boolean(
    decision?.finalDenomination &&
    isSupportedDenomination(decision.finalDenomination) &&
    (decision.status === 'SUCCESS' ||
      decision.status === 'SUCCESS_BY_CONSENSUS' ||
      decision.status === 'SUCCESS_BY_MULTI_EVIDENCE'),
  );
}

export function isRecognitionSuccess(decision: RecognitionDecision | null | undefined): boolean {
  return isSuccessfulSupportedDenomination(decision);
}

export interface GeminiEvidence {
  noteDetected: boolean;
  denominationCandidate: SupportedDenomination | null;
  visibleNumeral: string | null;
  confidence: number;
  imageQuality: 'good' | 'acceptable' | 'poor';
  unsupported2000Evidence: boolean;
  visualAssistance: VisualAssistanceStatus;
  visibleFeatures?: VisualSecurityFeature[];
}

export interface VisualSecurityFeature {
  id: string;
  label: string;
  status: 'CONSISTENT' | 'REQUIRES_CHECK' | 'NOT_ASSESSED';
  detail: string;
}
export interface VisualSecurityAnalysis {
  documentType?: DocumentType;
  assessment?:
    'VISUALLY_CONSISTENT' | 'SUSPICIOUS' | 'UNABLE_TO_VERIFY' | 'SPECIMEN_OR_SAMPLE' | 'PROCESSING';
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
  status: VisualAssistanceStatus;
  message: string;
  features: VisualSecurityFeature[];
  observations?: string[];
  suspiciousObservations?: string[];
  limitations?: string[];
  reasonCode?: string;
}

export interface ImageQualityResult {
  acceptable: boolean;
  blurScore: number | null;
  brightness: 'dark' | 'good' | 'bright' | 'unknown';
  contrast: 'low' | 'good' | 'unknown';
  glareDetected: boolean;
  noteCoverage: number | null;
  perspectiveAcceptable: boolean | null;
  multipleNotesLikely: boolean;
  reasonCodes: string[];
}

export type VisualAssistanceStatus =
  | 'SPECIMEN_OR_SAMPLE'
  | 'NO_OBVIOUS_ANOMALY'
  | 'NEEDS_FURTHER_CHECK'
  | 'INSUFFICIENT_IMAGE'
  | 'ANALYSIS_UNAVAILABLE'
  | 'PROCESSING';

export interface DecisionInput {
  scanId?: string;
  secondaryStatus?: 'OK' | 'NOT_REQUESTED' | 'ANALYSIS_UNAVAILABLE';
  ml: ModelPrediction | null;
  ocr: OCRResult | null;
  gemini: GeminiEvidence | null;
  quality: ImageQualityResult;
  predictionMode: PredictionMode;
  mlAvailable: boolean;
  denominationAssessment?: unknown;
  notePresenceEvidence?: boolean;
}

export interface RecognitionDecision {
  scanId?: string;
  resolutionMethod?:
    | 'LOW_CONFIDENCE_MULTI_EVIDENCE'
    | 'LOW_CONFIDENCE_TFLITE_GEMINI_CONSENSUS'
    | 'OCR_GEMINI_WITH_UNCERTAIN_TFLITE';
  decisionSource?: DecisionSource;
  secondaryDenominationEvidence?: DenominationAssessment;
  status: RecognitionStatus;
  finalDenomination: SupportedDenomination | null;
  confidenceLevel: ConfidenceLevel;
  reasonCodes: string[];
  needsRetake: boolean;
  predictionMode: PredictionMode;
  isDemo: boolean;
  visualSecurity: VisualSecurityAnalysis;
  securityAssessment?: VisualSecurityAssessmentResult;
}
