import { env } from '../../config/env.js';
import { cloudDeadline, recordAiProviderAttempt } from '../geminiUsage.js';
import type { EvidenceFailure, GeminiTransportTiming } from '../geminiStructuredEvidence.js';
import { validateCanonicalEvidence } from './canonicalEvidence.js';
import { GeminiSecurityProvider } from './geminiProvider.js';
import { GroqSecurityProvider, GROQ_MODEL } from './groqProvider.js';
import { OpenRouterSecurityProvider } from './openrouterProvider.js';
import { DOTS_FREE_MODEL } from './openrouterModelOptions.js';
import type { SecurityVisionProvider, VisionProviderRequest } from './types.js';

export type AIResultValidator = (
  raw: unknown,
  provider: SecurityVisionProvider['name'],
  operation: 'denomination' | 'security' | 'support',
) => unknown;

const providers: SecurityVisionProvider[] = [
  new GeminiSecurityProvider(),
  new GroqSecurityProvider(),
  new OpenRouterSecurityProvider(),
];
const models = ['gemini-3.6-flash', GROQ_MODEL, DOTS_FREE_MODEL] as const;

function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    if (signal.aborted) abort();
  });
}

/** Fixed free-compatible order. Only strict canonical validity can end the chain. */
export class AIProviderManager {
  get configured() {
    return providers.some((provider) => provider.configured);
  }
  async requestStructuredEvidence(
    req: VisionProviderRequest,
    resultValidator?: AIResultValidator,
  ): Promise<unknown | null> {
    const deadline = cloudDeadline(env.AI_CLOUD_TIMEOUT_MS);
    const started = Date.now();
    let finalFailure: EvidenceFailure = 'GEMINI_CONFIGURATION_ERROR';
    const total: GeminiTransportTiming = {
      geminiMs: 0,
      parseMs: 0,
      totalMs: 0,
      requestCount: 0,
      retryCount: 0,
      httpStatus: null,
    };
    try {
      for (let index = 0; index < providers.length; index++) {
        if (req.signal?.aborted) {
          finalFailure = 'GEMINI_CANCELLED';
          break;
        }
        const remaining = deadline - Date.now();
        if (remaining <= 0) {
          finalFailure = 'GEMINI_TIMEOUT';
          break;
        }
        const provider = providers[index]!;
        const model = models[index]!;
        const attemptStarted = Date.now();
        const timeout = Math.max(
          1,
          Math.min(remaining, req.generationTimeoutMs ?? 30000, index < 2 ? 8000 : 14000),
        );
        const signal = AbortSignal.any([
          ...(req.signal ? [req.signal] : []),
          AbortSignal.timeout(timeout),
        ]);
        let failure: EvidenceFailure = 'GEMINI_CONFIGURATION_ERROR';
        let resultCategory = 'AI_CONFIGURATION_ERROR';
        let result: unknown | null = null;
        let timing: GeminiTransportTiming | undefined;
        const trace = {
          ...req.trace,
          operation: req.trace?.operation ?? ('denomination' as const),
          provider: provider.name,
          model,
          providerPosition: index + 1,
        };
        try {
          if (provider.configured) {
            const raw = await abortable(
              provider.requestStructuredEvidence({
                ...req,
                trace,
                signal,
                generationTimeoutMs: timeout,
                onFailure: (category) => {
                  failure = category;
                },
                options: {
                  ...req.options,
                  model,
                  verifyCapability: false,
                  maxAttempts: 1,
                  onTiming: (value) => {
                    timing = value;
                  },
                },
              }),
              signal,
            );
            if (raw !== null) {
              try {
                if (resultValidator) result = resultValidator(raw, provider.name, trace.operation);
                else if (trace.operation === 'support') throw new Error('Support validator required');
                else result = validateCanonicalEvidence(raw, provider.name, trace.operation);
                resultCategory = 'SUCCESS';
              } catch {
                failure = 'GEMINI_SCHEMA_ERROR';
                resultCategory = 'AI_SCHEMA_ERROR';
              }
            } else
              resultCategory =
                (failure as EvidenceFailure) === 'GEMINI_TIMEOUT'
                  ? 'AI_TIMEOUT'
                  : 'AI_PROVIDER_ERROR';
          }
        } catch (error) {
          failure = req.signal?.aborted
            ? 'GEMINI_CANCELLED'
            : signal.aborted
              ? 'GEMINI_TIMEOUT'
              : error instanceof TypeError
                ? 'GEMINI_NETWORK_ERROR'
                : 'GEMINI_INVALID_RESPONSE';
          resultCategory =
            (failure as EvidenceFailure) === 'GEMINI_TIMEOUT' ? 'AI_TIMEOUT' : 'AI_PROVIDER_ERROR';
        }
        const latencyMs = Date.now() - attemptStarted;
        total.geminiMs += timing?.geminiMs ?? latencyMs;
        total.parseMs += timing?.parseMs ?? 0;
        total.requestCount += timing?.requestCount ?? (provider.configured ? 1 : 0);
        total.httpStatus = timing?.httpStatus ?? null;
        const attempt = {
          provider: provider.name,
          model,
          providerPosition: index + 1,
          operation: trace.operation,
          httpStatus: total.httpStatus,
          latencyMs,
          retryCount: 0,
          resultCategory,
        };
        recordAiProviderAttempt(attempt);
        console.info('[CurrencyAI AI Provider] attempt', {
          ...trace,
          ...attempt,
          ...(result === null ? { compatibilityCode: failure } : {}),
        });
        if (result !== null) {
          total.provider = provider.name;
          total.model = model;
          if (req.trace) Object.assign(req.trace, trace);
          return result;
        }
        finalFailure = failure;
        // Never fail over a cancelled user request. All remaining nulls are technical failures.
        if (req.signal?.aborted) break;
      }
      req.onFailure?.(finalFailure);
      return null;
    } finally {
      total.totalMs = Date.now() - started;
      try {
        req.options?.onTiming?.(total);
      } catch {
        /* telemetry cannot alter decisions */
      }
    }
  }
}
