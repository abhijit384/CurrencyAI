export interface HistoryEntry {
  id: string;
  createdAt: string;
  denomination: string | null;
  confidenceLevel: string | null;
  status: string;
  predictionMode: string;
}
/** History's API does not return authenticity. Never manufacture REAL/FAKE from recognition status. */
export function historyRecognitionStatus(status: string): string {
  const labels: Record<string, string> = {
    SUCCESS: 'Denomination recognized',
    SUCCESS_BY_CONSENSUS: 'Denomination recognized',
    SUCCESS_BY_MULTI_EVIDENCE: 'Denomination recognized',
    LOW_CONFIDENCE: 'Denomination uncertain',
    MODEL_DISAGREEMENT: 'Denomination uncertain',
    INSUFFICIENT_IMAGE: 'Image needs another scan',
    NO_CURRENCY_DETECTED: 'No supported currency note detected',
    MULTIPLE_NOTES: 'More than one note detected',
    INVALID_CURRENCY_NOTE: 'Unsupported currency note',
    MODEL_UNAVAILABLE: 'Recognition unavailable',
    ANALYSIS_UNAVAILABLE: 'Recognition unavailable',
    PROCESSING_ERROR: 'Recognition unavailable',
  };
  return labels[status] ?? 'Recognition status unavailable';
}
export function historyLabel(item: HistoryEntry): string {
  const date = new Date(item.createdAt);
  return `${item.denomination ? `${item.denomination} rupees` : 'Denomination unavailable'}. ${historyRecognitionStatus(item.status)}. ${item.confidenceLevel ? `${item.confidenceLevel.toLowerCase()} recognition confidence.` : 'Recognition confidence unavailable.'} ${item.predictionMode === 'mock' ? 'Demonstration scan. ' : ''}Scanned ${Number.isNaN(date.getTime()) ? 'at an unavailable time' : date.toLocaleString()}.`;
}
