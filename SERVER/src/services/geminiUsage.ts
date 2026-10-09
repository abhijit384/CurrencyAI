import { AsyncLocalStorage } from 'node:async_hooks';
import type { EvidenceTrace } from './geminiFailure.js';

export interface GeminiUsageSummary {
  scanId: string;
  denominationRequests: number;
  securityRequests: number;
  retries: number;
  totalGeminiRequests: number;
}
interface Usage {
  summary: GeminiUsageSummary;
  active: number;
  completionRequested: boolean;
  printed: boolean;
  touchedAt: number;
  cloudDeadline?: number;
  providersAttempted: AiProviderAttempt[];
  winningProvider: string | null;
}
const scope = new AsyncLocalStorage<Usage>();
// Diagnostic counters only: no images, keys, responses or decisions. One server process.
const scans = new Map<string, Usage>();
const RETENTION_MS = 30 * 60_000;
function fresh(scanId: string): Usage {
  return {
    summary: {
      scanId,
      denominationRequests: 0,
      securityRequests: 0,
      retries: 0,
      totalGeminiRequests: 0,
    },
    active: 0,
    completionRequested: false,
    printed: false,
    touchedAt: Date.now(),
    providersAttempted: [],
    winningProvider: null,
  };
}
function usageFor(userId: string, scanId: string): Usage {
  const now = Date.now();
  for (const [key, usage] of scans) {
    if (!usage.active && now - usage.touchedAt > RETENTION_MS) scans.delete(key);
  }
  const key = JSON.stringify([userId, scanId]);
  let usage = scans.get(key);
  if (!usage) {
    usage = fresh(scanId);
    scans.set(key, usage);
  }
  usage.touchedAt = now;
  return usage;
}
export function runGeminiUsageScope<T>(userId: string, scanId: string, action: () => T): T {
  return scope.run(usageFor(userId, scanId), action);
}
function printCompleted(usage: Usage) {
  if (usage.completionRequested && !usage.active && !usage.printed) {
    usage.printed = true;
    console.info('[CurrencyAI Gemini Usage Summary]', { ...usage.summary });
    console.info('[CurrencyAI AI Provider] scan-summary', {
      scanId: usage.summary.scanId,
      providersAttempted: usage.providersAttempted,
      winningProvider: usage.winningProvider,
    });
  }
}
/** Keep a completion notification from printing a partial count during an in-flight retry. */
export async function trackGeminiOperation<T>(action: () => Promise<T>): Promise<T> {
  const usage = scope.getStore();
  if (!usage) return action();
  usage.active++;
  try {
    return await action();
  } finally {
    usage.active--;
    usage.touchedAt = Date.now();
    printCompleted(usage);
  }
}
/** Called immediately before each actual fetch invocation; never receives headers or a body. */
export function createGeminiRequestRecorder(trace: EvidenceTrace) {
  const usage = scope.getStore() ?? fresh(trace.scanId ?? 'untracked');
  const attempts = new Map<string, number>();
  return (url: string, retryOverride?: number) => {
    const parsed = new URL(url);
    // Explicit whitelist, excluding credentials, query strings and request payloads.
    const endpoint = `${parsed.origin}${parsed.pathname}`;
    const retryAttempt = retryOverride ?? attempts.get(endpoint) ?? 0;
    attempts.set(endpoint, retryAttempt + 1);
    const operation = trace.operation ?? 'denomination';
    if (operation === 'support') {
      console.info('[CurrencyAI AI Provider] request', {
        scanId: trace.scanId ?? null,
        provider: trace.provider ?? null,
        model: trace.model ?? null,
        operation,
        endpoint,
        retryAttempt,
      });
      return;
    }
    usage.summary[operation === 'denomination' ? 'denominationRequests' : 'securityRequests']++;
    usage.summary.totalGeminiRequests++;
    if (retryAttempt > 0) usage.summary.retries++;
    usage.touchedAt = Date.now();
    usage.printed = false;
    console.info('[CurrencyAI Gemini Usage]', {
      scanId: usage.summary.scanId,
      requestNumber: usage.summary.totalGeminiRequests,
      operation,
      endpoint,
      retryAttempt,
    });
  };
}
export function completeGeminiUsage(userId: string, scanId: string): GeminiUsageSummary | null {
  const usage = usageFor(userId, scanId);
  usage.completionRequested = true;
  printCompleted(usage);
  return usage.active ? null : { ...usage.summary };
}

export interface AiProviderAttempt {
  provider: 'gemini' | 'groq' | 'openrouter';
  model: string;
  providerPosition: number;
  operation: 'denomination' | 'security' | 'support';
  httpStatus: number | null;
  latencyMs: number;
  retryCount: number;
  resultCategory: string;
}
export function cloudDeadline(totalMs: number): number {
  const usage = scope.getStore();
  if (!usage) return Date.now() + totalMs;
  return (usage.cloudDeadline ??= Date.now() + totalMs);
}
export function recordAiProviderAttempt(attempt: AiProviderAttempt) {
  const usage = scope.getStore();
  if (!usage) return;
  usage.providersAttempted.push(attempt);
  if (attempt.resultCategory === 'SUCCESS') usage.winningProvider = attempt.provider;
}
export function aiProviderSummary() {
  const usage = scope.getStore();
  return usage
    ? { providersAttempted: [...usage.providersAttempted], winningProvider: usage.winningProvider }
    : null;
}
