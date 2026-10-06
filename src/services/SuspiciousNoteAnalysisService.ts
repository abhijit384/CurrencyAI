import type {
  DecisionInput,
  SupportedDenomination,
  VisualSecurityAnalysis,
  VisualSecurityFeature,
} from '@/types/recognition';
const messages = {
  SPECIMEN_OR_SAMPLE: 'This is not valid circulating currency.',
  NO_OBVIOUS_ANOMALY: 'No obvious visual anomaly was detected in the visible features.',
  NEEDS_FURTHER_CHECK: 'Some visible features require further checking.',
  INSUFFICIENT_IMAGE:
    'I cannot reliably assess the visible security features from this image. Please take a clearer picture.',
  ANALYSIS_UNAVAILABLE: 'Visual security analysis is currently unavailable.',
  PROCESSING: 'Analyzing visible security features…',
} as const;
export class SuspiciousNoteAnalysisService {
  unavailable(): VisualSecurityAnalysis {
    return { status: 'ANALYSIS_UNAVAILABLE', message: messages.ANALYSIS_UNAVAILABLE, features: [] };
  }
  analyze(
    input: DecisionInput,
    denomination: SupportedDenomination | null,
  ): VisualSecurityAnalysis {
    if (!input.quality.acceptable)
      return {
        status: 'INSUFFICIENT_IMAGE',
        message: messages.INSUFFICIENT_IMAGE,
        features: [
          {
            id: 'image_quality',
            label: 'Image quality',
            status: 'REQUIRES_CHECK',
            detail: 'Blur, glare, lighting, crop, perspective, or note coverage is insufficient.',
          },
        ],
      };
    if (!denomination || !input.gemini) return this.unavailable();
    const features: VisualSecurityFeature[] = [...(input.gemini.visibleFeatures ?? [])];
    const ocrCandidate = input.ocr?.denominationCandidate;
    if (ocrCandidate)
      features.unshift({
        id: 'visible_denomination',
        label: 'Visible denomination',
        status: ocrCandidate === denomination ? 'CONSISTENT' : 'REQUIRES_CHECK',
        detail:
          ocrCandidate === denomination
            ? 'Visible numerals agree with the identified denomination.'
            : 'Visible numerals do not agree with the identified denomination.',
      });
    if (input.gemini.imageQuality === 'poor')
      return { status: 'INSUFFICIENT_IMAGE', message: messages.INSUFFICIENT_IMAGE, features };
    if (input.gemini.denominationCandidate && input.gemini.denominationCandidate !== denomination)
      return { status: 'NEEDS_FURTHER_CHECK', message: messages.NEEDS_FURTHER_CHECK, features };
    const status = features.some((feature) => feature.status === 'REQUIRES_CHECK')
      ? 'NEEDS_FURTHER_CHECK'
      : input.gemini.visualAssistance;
    return { status, message: messages[status], features };
  }
}
