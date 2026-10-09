import { env } from '../../config/env.js';
import { classifyGeminiProviderFailure, type GeminiFailureCategory } from '../geminiFailure.js';
import { parseGeminiJson } from '../geminiResponseBoundary.js';
import { createGeminiRequestRecorder } from '../geminiUsage.js';
import type { SecurityVisionProvider, VisionProviderRequest } from './types.js';

export const GROQ_MODEL = 'qwen/qwen3.8-27b';
export const GROQ_EVIDENCE_PROMPT = `Additional evidence discipline: Do not assert front/reverse side, exact series, feature counts, or physical security properties unless directly supported by visible details. A blank region is not proof of a particular side or a missing feature. Describe visible denomination markings and resolved design details without guessing side or series. Hidden, blurred or untestable features are not absent. Never assert authenticity. If security evidence is insufficient or confidence is LOW, choose UNABLE_TO_VERIFY, never VISUALLY_CONSISTENT. Side/series uncertainty alone is not suspicious evidence.`;

/** Groq constrained decoding requires every declared object property, including nested ones. */
export function groqStrictSchema(raw: unknown): unknown {
  if (Array.isArray(raw)) return raw.map(groqStrictSchema);
  if (!raw || typeof raw !== 'object') return raw;
  const value: Record<string, unknown> = Object.fromEntries(
    Object.entries(raw).map(([key, val]) => [key, groqStrictSchema(val)]),
  );
  delete value.$schema;
  if (value.type === 'object' && value.properties && typeof value.properties === 'object') {
    value.required = Object.keys(value.properties);
    value.additionalProperties = false;
  }
  return value;
}

export class GroqSecurityProvider implements SecurityVisionProvider {
  readonly name = 'groq' as const;
  get configured() {
    return Boolean(env.GROQ_API_KEY);
  }
  async requestStructuredEvidence(req: VisionProviderRequest): Promise<unknown | null> {
    const started = Date.now();
    let httpStatus: number | null = null;
    let count = 0;
    let accepted = false;
    let category: GeminiFailureCategory = 'GEMINI_CONFIGURATION_ERROR';
    try {
      if (!this.configured || (env.GROQ_MODEL && env.GROQ_MODEL !== GROQ_MODEL)) return null;
      req.signal?.throwIfAborted();
      const endpoint = 'https://api.groq.com/openai/v1/chat/completions';
      createGeminiRequestRecorder({ ...req.trace, provider: 'groq', model: GROQ_MODEL })(endpoint);
      count++;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + env.GROQ_API_KEY,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.any([
          ...(req.signal ? [req.signal] : []),
          AbortSignal.timeout(req.generationTimeoutMs ?? 8000),
        ]),
        body: JSON.stringify({
          model: GROQ_MODEL,
          service_tier: 'on_demand',
          temperature: 0,
          reasoning_effort: 'none',
          max_completion_tokens: Math.min(2048, req.options?.maxOutputTokens ?? 2048),
          messages: [
            { role: 'system', content: req.prompt + '\n' + GROQ_EVIDENCE_PROMPT },
            {
              role: 'user',
              content: [
                { type: 'text', text: JSON.stringify(req.context) },
                ...req.images.map((data) => ({
                  type: 'image_url',
                  image_url: { url: 'data:image/jpeg;base64,' + data },
                })),
              ],
            },
          ],
          response_format: {
            type: 'json_schema',
            json_schema: {
              name:
                req.trace?.operation === 'support'
                  ? 'support_answer'
                  : req.trace?.operation === 'security'
                    ? 'security_evidence'
                    : 'denomination_evidence',
              strict: true,
              schema: groqStrictSchema(req.responseJsonSchema),
            },
          },
        }),
      });
      httpStatus = response.status;
      const envelope = (await response.json()) as {
        choices?: { finish_reason?: string; message?: { content?: unknown } }[];
      };
      if (!response.ok) {
        category = classifyGeminiProviderFailure(response.status, envelope).category;
        return null;
      }
      const choice = envelope.choices?.[0];
      if (
        choice?.finish_reason !== 'stop' ||
        typeof choice.message?.content !== 'string' ||
        !choice.message.content.trim()
      ) {
        category = 'GEMINI_INVALID_RESPONSE';
        return null;
      }
      category = 'GEMINI_INVALID_RESPONSE';
      const parsed = parseGeminiJson(choice.message.content);
      accepted = true;
      return parsed;
    } catch (error) {
      category =
        error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name)
          ? 'GEMINI_TIMEOUT'
          : error instanceof TypeError
            ? 'GEMINI_NETWORK_ERROR'
            : 'GEMINI_INVALID_RESPONSE';
      return null;
    } finally {
      try {
        req.options?.onTiming?.({
          geminiMs: Date.now() - started,
          parseMs: 0,
          totalMs: Date.now() - started,
          requestCount: count,
          retryCount: 0,
          httpStatus,
        });
      } catch {
        /* Telemetry cannot invalidate provider evidence. */
      }
      if (!accepted) req.onFailure?.(category);
    }
  }
}
