import type { GeminiFailureCategory, EvidenceTrace } from './geminiFailure.js';
import { getSecurityVisionProvider } from './aiProviders/securityVisionProvider.js';

export type EvidenceFailure = GeminiFailureCategory;
export type { EvidenceTrace } from './geminiFailure.js';

export interface GeminiTransportTiming {
  provider?: 'gemini' | 'groq' | 'openrouter';
  model?: string;
  geminiMs: number;
  parseMs: number;
  totalMs: number;
  requestCount: number;
  retryCount: number;
  httpStatus: number | null;
}

export interface GeminiRequestOptions {
  verifyCapability?: boolean;
  // Managed failover owns the attempt budget; legacy direct callers remain compatible.
  maxAttempts?: 1 | 2;
  retryDelayMs?: number;
  maxOutputTokens?: number;
  model?: string;
  thinkingLevel?: 'LOW' | 'MINIMAL';
  onTiming?: (timing: GeminiTransportTiming) => void;
}

/** One request owns vendor attempts, timers, parsing, fallback and cancellation. */
export async function requestStructuredEvidence(
  prompt: string,
  context: unknown,
  images: string[],
  responseJsonSchema: unknown,
  onFailure?: (category: EvidenceFailure) => void,
  trace: EvidenceTrace = {},
  generationTimeoutMs = 25_000,
  signal?: AbortSignal,
  options: GeminiRequestOptions = {},
): Promise<unknown | null> {
  return getSecurityVisionProvider().requestStructuredEvidence({
    prompt,
    context,
    images,
    responseJsonSchema,
    onFailure,
    trace,
    generationTimeoutMs,
    signal,
    options,
  });
}
