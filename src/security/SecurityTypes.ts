import type { ImageQualityResult, OCRResult, ModelPrediction } from '@/types/recognition';
export interface NoteEvidence {
  uri: string;
  width: number;
  height: number;
  quality: ImageQualityResult;
  ocr: OCRResult | null;
  prediction: ModelPrediction | null;
  roiSource?: string;
  localizationConfidence?: number;
}
export interface SecurityEvidence {
  documentType?: import('@/types/recognition').DocumentType;
  denomination: number | null;
  imageQuality: 'GOOD' | 'MARGINAL' | 'POOR';
  securityAssessment: 'VISUALLY_CONSISTENT' | 'SUSPICIOUS' | 'UNABLE_TO_VERIFY';
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
  observations: {
    feature: string;
    status: 'PRESENT' | 'ABSENT' | 'UNCLEAR' | 'NOT_TESTABLE_FROM_IMAGE';
    reason: string;
  }[];
  denominationEvidence: string[];
  suspiciousEvidence: string[];
  suspiciousObservations?: string[];
  warnings: string[];
}
