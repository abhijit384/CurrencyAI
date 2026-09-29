import type { VisualAssistanceStatus } from '@/types/recognition';
export interface VisualAssistanceResult { status: VisualAssistanceStatus; message: string; }
export class SuspiciousNoteAnalysisService {
  unavailable(): VisualAssistanceResult { return { status: 'ANALYSIS_UNAVAILABLE', message: 'The visual analysis is currently unavailable.' }; }
  fromGemini(status: VisualAssistanceStatus): VisualAssistanceResult { const messages: Record<VisualAssistanceStatus, string> = { NO_OBVIOUS_ANOMALY: 'No obvious visual anomaly detected.', NEEDS_FURTHER_CHECK: 'Some visible features require further checking.', INSUFFICIENT_IMAGE: 'I cannot reliably assess the note from this image. Please take a clearer picture.', ANALYSIS_UNAVAILABLE: 'The visual analysis is currently unavailable.' }; return { status, message: messages[status] }; }
}
