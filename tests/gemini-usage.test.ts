import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '@/api/client';
import { reportGeminiUsageCompletion } from '@/scan/GeminiUsage';
import { ScanLifecycle } from '@/scan/ScanLifecycle';
import type { RecognitionDecision } from '@/types/recognition';

vi.mock('@/api/client', () => ({ apiRequest: vi.fn() }));
const summary = {
  scanId: 'scan-A',
  denominationRequests: 1,
  securityRequests: 1,
  retries: 0,
  totalGeminiRequests: 2,
};
const decision: RecognitionDecision = {
  status: 'SUCCESS',
  finalDenomination: '500',
  confidenceLevel: 'HIGH',
  reasonCodes: [],
  needsRetake: false,
  predictionMode: 'on-device',
  isDemo: false,
  visualSecurity: {
    status: 'NO_OBVIOUS_ANOMALY',
    assessment: 'VISUALLY_CONSISTENT',
    message: '',
    features: [],
  },
};
beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.mocked(apiRequest).mockReset();
});
afterEach(() => vi.restoreAllMocks());
describe('non-blocking scan completion usage telemetry', () => {
  it('prints only whitelisted server counters and never sends an image', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      summary: { ...summary, apiKey: 'PRIVATE_KEY', imageBase64: 'PRIVATE_IMAGE' },
    });
    await reportGeminiUsageCompletion(summary.scanId);
    expect(apiRequest).toHaveBeenCalledWith(
      '/analysis/gemini-usage/complete',
      {
        method: 'POST',
        headers: { 'X-Scan-Id': summary.scanId },
      },
      5000,
    );
    expect(console.info).toHaveBeenCalledWith('[CurrencyAI Gemini Usage Summary]', summary);
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toMatch(
      /PRIVATE_KEY|PRIVATE_IMAGE/,
    );
  });
  it.each([
    { pending: true },
    { summary: { ...summary, scanId: 'scan-B' } },
    { summary: { ...summary, totalGeminiRequests: 99 } },
  ])('does not print an inaccurate or partial summary', async (result) => {
    vi.mocked(apiRequest).mockResolvedValue(result);
    await reportGeminiUsageCompletion(summary.scanId);
    expect(console.info).not.toHaveBeenCalled();
  });
  it('leaves committed results unchanged when the telemetry endpoint is unavailable', async () => {
    vi.mocked(apiRequest).mockRejectedValue(new Error('private transport details'));
    const scans = new ScanLifecycle(undefined, reportGeminiUsageCompletion);
    const tx = scans.beginScan();
    expect(await scans.runScan(tx.scanId, async () => decision)).toBe(true);
    expect(scans.state.decision).toEqual({ ...decision, scanId: tx.scanId });
    await vi.waitFor(() =>
      expect(console.warn).toHaveBeenCalledWith(
        '[CurrencyAI Gemini Usage Diagnostics] summary-unavailable',
        { scanId: tx.scanId },
      ),
    );
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
      'private transport details',
    );
  });
  it('notifies once for a committed scan and never waits for the telemetry request', async () => {
    const telemetry = Promise.withResolvers<void>();
    const completed = vi.fn(() => telemetry.promise);
    const scans = new ScanLifecycle(undefined, completed);
    const tx = scans.beginScan();
    const first = scans.runScan(tx.scanId, async () => decision);
    const duplicate = scans.runScan(tx.scanId, async () => decision);
    expect(await first).toBe(true);
    expect(await duplicate).toBe(true);
    expect(tx.commit(decision)).toBe(false);
    expect(completed).toHaveBeenCalledExactlyOnceWith(tx.scanId);
    telemetry.resolve();
  });
  it('does not notify for a stale scan that never commits', async () => {
    const completed = vi.fn();
    const scans = new ScanLifecycle(undefined, completed);
    const old = scans.beginScan();
    const pending = Promise.withResolvers<RecognitionDecision>();
    const oldJob = scans.runScan(old.scanId, () => pending.promise);
    await Promise.resolve();
    const current = scans.beginScan();
    pending.resolve(decision);
    expect(await oldJob).toBe(false);
    expect(completed).not.toHaveBeenCalled();
    expect(await scans.runScan(current.scanId, async () => decision)).toBe(true);
    expect(completed).toHaveBeenCalledExactlyOnceWith(current.scanId);
  });
});
