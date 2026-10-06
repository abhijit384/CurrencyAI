import { apiRequest } from '@/api/client';

export interface GeminiUsageSummary {
  scanId: string;
  denominationRequests: number;
  securityRequests: number;
  retries: number;
  totalGeminiRequests: number;
}
/** Fire-and-forget completion telemetry. Counters come from actual backend vendor fetches. */
export async function reportGeminiUsageCompletion(scanId: string): Promise<void> {
  try {
    const result = await apiRequest<{ summary?: GeminiUsageSummary; pending?: boolean }>(
      '/analysis/gemini-usage/complete',
      { method: 'POST', headers: { 'X-Scan-Id': scanId } },
      5000,
    );
    if (result.summary?.scanId === scanId) {
      const { denominationRequests, securityRequests, retries, totalGeminiRequests } =
        result.summary;
      if (
        [denominationRequests, securityRequests, retries, totalGeminiRequests].every(
          (count) => Number.isSafeInteger(count) && count >= 0,
        ) &&
        denominationRequests + securityRequests === totalGeminiRequests &&
        retries <= totalGeminiRequests
      )
        console.info('[CurrencyAI Gemini Usage Summary]', {
          scanId,
          denominationRequests,
          securityRequests,
          retries,
          totalGeminiRequests,
        });
      else console.warn('[CurrencyAI Gemini Usage Diagnostics] invalid-summary', { scanId });
    }
    // If still pending, the server prints the final count when the vendor operation settles.
  } catch {
    console.warn('[CurrencyAI Gemini Usage Diagnostics] summary-unavailable', { scanId });
  }
}
