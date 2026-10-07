import { z } from 'zod';
import {
  normalizeOpenRouterProbability,
  parseGeminiJson,
} from '../src/services/geminiResponseBoundary.js';

export const benchmarkDenominationSchema = z
  .strictObject({
    currency_detected: z.boolean(),
    denomination: z
      .union([
        z.literal(10),
        z.literal(20),
        z.literal(50),
        z.literal(100),
        z.literal(200),
        z.literal(500),
      ])
      .nullable(),
    unsupported_2000: z.boolean(),
    confidence: z.number().min(0).max(1),
    reason: z.string().min(1).max(1000),
  })
  .refine((v) => !v.unsupported_2000 || (v.currency_detected && v.denomination === null))
  .refine((v) => v.currency_detected || (!v.unsupported_2000 && v.denomination === null));

export function normalizeBenchmarkDenomination(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const value = { ...(raw as Record<string, unknown>) };
  if (typeof value.denomination === 'string' && /^(10|20|50|100|200|500)$/.test(value.denomination))
    value.denomination = Number(value.denomination);
  value.confidence = normalizeOpenRouterProbability(value.confidence, value.confidenceScale);
  if (value.confidenceScale === 'PERCENT' || value.confidenceScale === '0..100')
    delete value.confidenceScale;
  return value;
}

export function extractGroqJson(envelope: unknown): unknown {
  const value = envelope as {
    choices?: { finish_reason?: string; message?: { content?: unknown } }[];
  } | null;
  const choice = value?.choices?.[0];
  if (
    choice?.finish_reason !== 'stop' ||
    typeof choice.message?.content !== 'string' ||
    !choice.message.content.trim()
  )
    throw new Error('EMPTY_OR_INCOMPLETE_CONTENT');
  return parseGeminiJson(choice.message.content);
}

/** Outbound constraint strengthening for Groq strict mode, never weaken canonical Zod. */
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
export function resetMilliseconds(text: string | null): number {
  if (!text) return 0;
  const units: Record<string, number> = { ms: 1, s: 1000, m: 60000, h: 3600000 };
  return [...text.matchAll(/([\d.]+)(ms|s|m|h)/g)].reduce(
    (n, m) => n + Number(m[1]) * units[m[2]!]!,
    0,
  );
}
