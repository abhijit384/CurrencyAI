import { logAiExtraction, logAiExtractionFailure } from '../aiSchemaDiagnostics.js';
import { env } from '../../config/env.js';
import {
  classifyGeminiProviderFailure,
  logGeminiFailure,
  type GeminiFailureCategory as EvidenceFailure,
} from '../geminiFailure.js';
import { parseGeminiJson } from '../geminiResponseBoundary.js';
import { createGeminiRequestRecorder } from '../geminiUsage.js';
import type { VisionProviderRequest } from './types.js';
import { DOTS_FREE_MODEL, buildOpenRouterModelOptions } from './openrouterModelOptions.js';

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

export class OpenRouterSecurityProvider {
  readonly name = 'openrouter' as const;

  get configured(): boolean {
    return Boolean(env.OPENROUTER_API_KEY && env.OPENROUTER_MODEL);
  }

  async requestStructuredEvidence(req: VisionProviderRequest): Promise<unknown | null> {
    const started = Date.now();
    const model = req.options?.model ?? env.OPENROUTER_MODEL ?? 'UNCONFIGURED';
    const trace = {
      ...req.trace,
      provider: 'openrouter' as const,
      model,
    };
    const timeoutMs = req.generationTimeoutMs ?? 25_000;
    const retryDelayMs = Number.isFinite(req.options?.retryDelayMs)
      ? Math.min(5000, Math.max(350, req.options!.retryDelayMs!))
      : 350;

    let requestMs = 0;
    let parseMs = 0;
    let requestCount = 0;
    let retryCount = 0;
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
      console.info('[CurrencyAI AI Provider] timing', { ...trace, requestMs, ...timing });
      try {
        req.options?.onTiming?.(timing);
      } catch {
        /* Diagnostics cannot alter result */
      }
    };

    const fail = (category: EvidenceFailure) => {
      logGeminiFailure(trace, category, null, false, Date.now() - started);
      req.onFailure?.(category);
      reportTiming(null);
      return null;
    };

    if (
      !env.OPENROUTER_API_KEY ||
      model === 'UNCONFIGURED' ||
      (env.NODE_ENV !== 'test' && model !== DOTS_FREE_MODEL)
    )
      return fail('GEMINI_CONFIGURATION_ERROR');

    const headers: Record<string, string> = {
      Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://currency-ai-six.vercel.app',
      'X-Title': 'CurrencyAI',
    };

    const buildPayload = (useJsonSchema: boolean) => ({
      model,
      ...buildOpenRouterModelOptions(model),
      messages: [
        {
          role: 'system',
          content: req.prompt,
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: JSON.stringify(req.context) },
            ...req.images.map((data) => ({
              type: 'image_url',
              image_url: { url: `data:image/jpeg;base64,${data}` },
            })),
          ],
        },
      ],
      temperature: 0,
      max_tokens: Math.min(1500, req.options?.maxOutputTokens ?? 1500),
      response_format:
        useJsonSchema && req.responseJsonSchema
          ? {
              type: 'json_schema',
              json_schema: {
                name:
                  req.trace?.operation === 'support'
                    ? 'support_answer'
                    : req.trace?.operation === 'security'
                      ? 'security_evidence'
                      : 'denomination_evidence',
                strict: true,
                schema: req.responseJsonSchema,
              },
            }
          : { type: 'json_object' },
    });

    const recordRequest = createGeminiRequestRecorder(trace);
    const endpoint = 'https://openrouter.ai/api/v1/chat/completions';

    const timedFetch = async (url: string, init: RequestInit, timeout: number) => {
      const reqStart = Date.now();
      try {
        recordRequest(url);
        requestCount++;
        if (attempts.has(url)) retryCount++;
        attempts.add(url);
        return await fetch(url, {
          ...init,
          signal: req.signal
            ? AbortSignal.any([req.signal, AbortSignal.timeout(timeout)])
            : AbortSignal.timeout(timeout),
        });
      } finally {
        requestMs += Date.now() - reqStart;
      }
    };

    const readText = async (response: Response) => {
      const readStart = Date.now();
      try {
        return await response.text();
      } finally {
        requestMs += Date.now() - readStart;
      }
    };

    console.info('[CurrencyAI AI Provider] request', {
      ...trace,
      model,
      imageBase64Length: req.images.reduce((sum, img) => sum + img.length, 0),
      imageCount: req.images.length,
    });

    const useJsonSchema = Boolean(req.responseJsonSchema);

    for (let attempt = 0; attempt < (req.options?.maxAttempts ?? 2); attempt++) {
      let httpStatus: number | null = null;
      try {
        req.signal?.throwIfAborted();
        const body = JSON.stringify(buildPayload(useJsonSchema));
        const response = await timedFetch(endpoint, { method: 'POST', headers, body }, timeoutMs);
        httpStatus = response.status;

        await checkHttp(response, readText);
        req.signal?.throwIfAborted();

        const responseText = await readText(response);
        const parseStart = Date.now();
        let parsed: unknown;
        try {
          const result = JSON.parse(responseText) as {
            choices?: {
              message?: {
                content?: unknown;
              };
            }[];
          };
          if (!result || typeof result !== 'object' || Array.isArray(result))
            throw new TransportFailure('GEMINI_INVALID_RESPONSE', httpStatus);
          const choice = result.choices?.[0] as
            | {
                message?: { content?: unknown; parsed?: unknown; refusal?: unknown };
                finish_reason?: string;
              }
            | undefined;
          if (
            choice?.message?.refusal ||
            (choice?.finish_reason && choice.finish_reason !== 'stop')
          )
            throw new TransportFailure('GEMINI_INVALID_RESPONSE', httpStatus);
          const rawContent = choice?.message?.content ?? choice?.message?.parsed;
          if (rawContent === undefined || rawContent === null) {
            throw new TransportFailure('GEMINI_INVALID_RESPONSE', httpStatus);
          }

          let contentStr: string;
          if (typeof rawContent === 'string') {
            contentStr = rawContent;
          } else if (Array.isArray(rawContent)) {
            contentStr = rawContent
              .map((p) => {
                if (typeof p === 'string') return p;
                if (p && typeof p === 'object' && p.type === 'text' && typeof p.text === 'string')
                  return p.text;
                throw new TransportFailure('GEMINI_INVALID_RESPONSE', httpStatus);
              })
              .join('');
          } else if (typeof rawContent === 'object') {
            parsed = rawContent;
            contentStr = '';
          } else {
            throw new TransportFailure('GEMINI_INVALID_RESPONSE', httpStatus);
          }

          if (parsed === undefined) {
            parsed = parseGeminiJson(contentStr);
          }
          logAiExtraction(
            trace,
            parsed,
            Array.isArray(rawContent)
              ? 'content:array'
              : typeof rawContent === 'string'
                ? 'content:string'
                : 'structured:object',
            typeof rawContent === 'string' && /^\s*```/.test(rawContent),
          );
        } catch (error) {
          logAiExtractionFailure(trace);
          throw error;
        } finally {
          parseMs += Date.now() - parseStart;
        }

        req.signal?.throwIfAborted();
        reportTiming(httpStatus);
        return parsed;
      } catch (error) {
        let failure = req.signal?.aborted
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

        // Free capacity/rate limits rarely recover in 350ms. Preserve the local result
        // and let a later scan try again rather than doubling free requests.
        if (model.endsWith(':free') && failure.httpStatus === 429)
          failure = new TransportFailure(failure.category, failure.httpStatus, false);

        logGeminiFailure(
          trace,
          failure.category,
          failure.httpStatus,
          failure.retryable,
          Date.now() - started,
          attempt,
        );

        if (
          (req.options?.maxAttempts ?? 2) > 1 &&
          attempt === 0 &&
          failure.retryable &&
          !req.signal?.aborted
        ) {
          console.info('[CurrencyAI AI Provider] retry', {
            ...trace,
            category: failure.category,
            retryCount: 1,
            backoffMs: retryDelayMs,
          });
          try {
            await backoff(req.signal, retryDelayMs);
          } catch {
            return fail('GEMINI_CANCELLED');
          }
          continue;
        }

        req.onFailure?.(failure.category);
        reportTiming(failure.httpStatus);
        return null;
      }
    }

    return null;
  }
}
