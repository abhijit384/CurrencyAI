import { env } from '../config/env.js';
import {
  classifyGeminiProviderFailure,
  logGeminiFailure,
  type GeminiFailureCategory,
  type EvidenceTrace,
} from './geminiFailure.js';
import { parseGeminiJson } from './geminiResponseBoundary.js';
import { createGeminiRequestRecorder } from './geminiUsage.js';
export type EvidenceFailure = GeminiFailureCategory;
export type { EvidenceTrace } from './geminiFailure.js';
export interface GeminiTransportTiming {
  geminiMs: number;
  parseMs: number;
  totalMs: number;
  requestCount: number;
  retryCount: number;
  httpStatus: number | null;
}
export interface GeminiRequestOptions {
  verifyCapability?: boolean;
  retryDelayMs?: number;
  maxOutputTokens?: number;
  model?: string;
  thinkingLevel?: 'LOW' | 'MINIMAL';
  onTiming?: (timing: GeminiTransportTiming) => void;
}
// Capability metadata only; no scan images, evidence, decisions or failures are cached.
let modelCapability: { model: string; credential: string; expiresAt: number } | null = null;

class TransportFailure extends Error {
  constructor(
    readonly category: EvidenceFailure,
    readonly httpStatus: number | null = null,
    readonly retryable = false,
  ) {
    super(category);
  }
}
async function checkHttp(response: Response, readText: (response: Response) => Promise<string>) {
  if (response.ok) return;
  // Read failed provider responses before deciding whether another call is allowed.
  // Plain-text errors can also explicitly identify quota; no provider body is logged.
  let payload: unknown;
  try {
    const body = await readText(response);
    try {
      payload = JSON.parse(body);
    } catch {
      payload = { error: { message: body } };
    }
  } catch {
    payload = null;
  }
  const failure = classifyGeminiProviderFailure(response.status, payload);
  throw new TransportFailure(failure.category, response.status, failure.retryable);
}
function backoff(signal?: AbortSignal, delayMs = 350) {
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(new TransportFailure('GEMINI_CANCELLED'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, delayMs);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
  });
}

/** One request owns both vendor attempts, timers, parsing and cancellation. */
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
  const started = Date.now();
  const retryDelayMs = Number.isFinite(options.retryDelayMs)
    ? Math.min(5000, Math.max(350, options.retryDelayMs!))
    : 350;
  let requestMs = 0;
  let parseMs = 0;
  let requestCount = 0;
  let retryCount = 0;
  let fallbackUsed = false;
  const attempts = new Set<string>();

  const reportTiming = (httpStatus: number | null) => {
    const timing = {
      geminiMs: requestMs,
      parseMs,
      totalMs: Date.now() - started,
      requestCount,
      retryCount,
      httpStatus,
    };
    console.info('[CurrencyAI Gemini] timing', { ...trace, requestMs, ...timing });
    // Diagnostics must never turn accepted evidence into a request failure.
    try {
      options.onTiming?.(timing);
    } catch {
      /* Optional diagnostics only. */
    }
  };
  let model = (options.model ?? env.GEMINI_MODEL)?.replace(/^models\//, '');
  const fail = (category: EvidenceFailure) => {
    logGeminiFailure(trace, category, null, false, Date.now() - started);
    onFailure?.(category);
    reportTiming(null);
    return null;
  };
  if (!env.GEMINI_API_KEY || !model) return fail('GEMINI_CONFIGURATION_ERROR');
  if (/lite/i.test(model) || (env.NODE_ENV !== 'test' && !/^gemini-\d+(?:\.\d+)?-flash$/.test(model)) || !/^[a-zA-Z0-9._-]+$/.test(model)) return fail('GEMINI_MODEL_ERROR');
  const headers = { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY };
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: prompt }] },
    contents: [
      {
        role: 'user',
        parts: [
          { text: JSON.stringify(context) },
          ...images.map((data) => ({ inlineData: { mimeType: 'image/jpeg', data } })),
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseJsonSchema,
      ...(options.maxOutputTokens ? { maxOutputTokens: options.maxOutputTokens } : {}),
      ...(options.thinkingLevel && /^gemini-3(?:[.-]|$)/.test(model)
        ? { thinkingConfig: { thinkingLevel: options.thinkingLevel } }
        : {}),
    },
  });
  let verified =
    options.verifyCapability === false ||
    (env.NODE_ENV !== 'test' &&
      modelCapability?.model === model &&
      modelCapability.credential === env.GEMINI_API_KEY &&
      modelCapability.expiresAt > Date.now());
  const recordRequest = createGeminiRequestRecorder(trace);
  const timedFetch = async (url: string, init: RequestInit, timeout: number) => {
    const requestStart = Date.now();
    try {
      recordRequest(url, fallbackUsed ? 1 : undefined);
      requestCount++;
      if (fallbackUsed || attempts.has(url)) retryCount++;
      attempts.add(url);
      return await fetch(url, {
        ...init,
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(timeout)])
          : AbortSignal.timeout(timeout),
      });
    } finally {
      requestMs += Date.now() - requestStart;
    }
  };
  const readText = async (response: Response) => {
    const startedRead = Date.now();
    try {
      return await response.text();
    } finally {
      requestMs += Date.now() - startedRead;
    }
  };
  console.info('[CurrencyAI Gemini] request', {
    ...trace,
    imageBase64Length: images.reduce((sum, image) => sum + image.length, 0),
    imageCount: images.length,
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    let httpStatus: number | null = null;
    try {
      signal?.throwIfAborted();
      if (!verified) {
        const available = await timedFetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}`,
          { headers },
          8000,
        );
        httpStatus = available.status;
        await checkHttp(available, readText);
        const metadataText = await readText(available);
        const parseStart = Date.now();
        let metadata: unknown;
        try {
          metadata = JSON.parse(metadataText);
        } finally {
          parseMs += Date.now() - parseStart;
        }
        const methods =
          metadata && typeof metadata === 'object'
            ? (metadata as { supportedGenerationMethods?: unknown }).supportedGenerationMethods
            : undefined;
        if (!Array.isArray(methods) || !methods.includes('generateContent'))
          throw new TransportFailure('GEMINI_MODEL_ERROR', httpStatus);
        verified = true;
        modelCapability = {
          model,
          credential: env.GEMINI_API_KEY,
          expiresAt: Date.now() + 300_000,
        };
      }
      httpStatus = null; // A successful probe is not the generation request's HTTP status.
      const response = await timedFetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        { method: 'POST', headers, body },
        generationTimeoutMs,
      );
      httpStatus = response.status;
      await checkHttp(response, readText);
      signal?.throwIfAborted();
      const responseText = await readText(response);
      const parseStart = Date.now();
      let parsed: unknown;
      try {
        const result: unknown = JSON.parse(responseText);
        const candidates =
          result && typeof result === 'object'
            ? (result as { candidates?: unknown }).candidates
            : undefined;
        const candidate = Array.isArray(candidates) ? candidates[0] : undefined;
        if (candidate?.finishReason !== 'STOP' || !Array.isArray(candidate?.content?.parts))
          throw new TransportFailure('GEMINI_INVALID_RESPONSE', httpStatus);
        const text = candidate.content.parts
          .map((part: { text?: unknown }) => (typeof part?.text === 'string' ? part.text : ''))
          .join('');
        if (!text) throw new TransportFailure('GEMINI_INVALID_RESPONSE', httpStatus);
        parsed = parseGeminiJson(text);
      } finally {
        parseMs += Date.now() - parseStart;
      }
      signal?.throwIfAborted();
      reportTiming(httpStatus);
      return parsed;
    } catch (error) {
      const failure = signal?.aborted
        ? new TransportFailure('GEMINI_CANCELLED')
        : error instanceof TransportFailure
          ? error
          : error instanceof SyntaxError
            ? new TransportFailure('GEMINI_INVALID_RESPONSE', httpStatus)
            : error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name)
              ? new TransportFailure('GEMINI_TIMEOUT', httpStatus, true)
              : error instanceof TypeError
                ? new TransportFailure('GEMINI_NETWORK_ERROR', httpStatus, true)
                : new TransportFailure('GEMINI_INVALID_RESPONSE', httpStatus);
      logGeminiFailure(
        trace,
        failure.category,
        failure.httpStatus,
        failure.retryable,
        Date.now() - started,
        attempt,
      );
      if (attempt === 0 && failure.retryable && !signal?.aborted) {
        // The fallback replaces the existing retry, never adds another attempt.
        const fallback = env.GEMINI_FALLBACK_MODEL ?? 'gemini-3.5-flash';
        if (model === 'gemini-3.8-flash' &&
            ['GEMINI_TEMPORARILY_UNAVAILABLE', 'GEMINI_TIMEOUT'].includes(failure.category)) {
          if (fallback !== 'gemini-3.5-flash') return fail('GEMINI_CONFIGURATION_ERROR');
          console.info('[CurrencyAI Gemini] fallback', {
            ...trace, primaryModel: model, fallbackModel: fallback,
            category: failure.category, retryCount: 1,
          });
          model = fallback;
          fallbackUsed = true;
          // Generation itself verifies model access; no extra fallback probe.
          verified = true;
        }
        console.info('[CurrencyAI Gemini] retry', {
          ...trace,
          category: failure.category,
          retryCount: 1,
          backoffMs: retryDelayMs,
        });
        try {
          await backoff(signal, retryDelayMs);
        } catch {
          return fail('GEMINI_CANCELLED');
        }
        continue;
      }
      onFailure?.(failure.category);
      reportTiming(failure.httpStatus);
      return null;
    }
  }
  return null;
}
