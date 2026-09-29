export const SUPPORTED_DENOMINATIONS = ['10', '20', '50', '100', '200', '500'] as const;
export const MODEL_CLASSES = [
  ...SUPPORTED_DENOMINATIONS,
  'UNSUPPORTED_2000',
  'OTHER_INVALID',
] as const;

export type SupportedDenomination = (typeof SUPPORTED_DENOMINATIONS)[number];
export type ModelClass = (typeof MODEL_CLASSES)[number];
export type PredictionMode = 'on-device' | 'backend' | 'mock';
export type ConfidenceLevel = 'HIGH' | 'MODERATE' | 'LOW' | null;
export type RecognitionStatus =
  | 'SUCCESS'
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
  className: ModelClass;
  probability: number;
  modelVersion: string;
}

export interface OCRResult {
  rawText: string;
  detectedNumerals: string[];
  denominationCandidate: SupportedDenomination | null;
  confidenceOrNull: number | null;
  unsupported2000Evidence: boolean;
}

export interface GeminiEvidence {
  noteDetected: boolean;
  denominationCandidate: SupportedDenomination | null;
  visibleNumeral: string | null;
  confidence: number;
  imageQuality: 'good' | 'acceptable' | 'poor';
  unsupported2000Evidence: boolean;
  visualAssistance: VisualAssistanceStatus;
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
  | 'NO_OBVIOUS_ANOMALY'
  | 'NEEDS_FURTHER_CHECK'
  | 'INSUFFICIENT_IMAGE'
  | 'ANALYSIS_UNAVAILABLE';

export interface DecisionInput {
  ml: ModelPrediction | null;
  ocr: OCRResult | null;
  gemini: GeminiEvidence | null;
  quality: ImageQualityResult;
  predictionMode: PredictionMode;
  mlAvailable: boolean;
}

export interface RecognitionDecision {
  status: RecognitionStatus;
  finalDenomination: SupportedDenomination | null;
  confidenceLevel: ConfidenceLevel;
  reasonCodes: string[];
  needsRetake: boolean;
  predictionMode: PredictionMode;
  isDemo: boolean;
}
