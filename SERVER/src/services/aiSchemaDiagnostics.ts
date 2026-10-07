import { z } from 'zod';
import type { EvidenceTrace } from './geminiFailure.js';
const knownKeys = new Set([
  'denominationAssessment',
  'securityAssessment',
  'denomination',
  'detected',
  'confidence',
  'confidenceScale',
  'visibleNumeral',
  'evidence',
  'visibleEvidence',
  'visibleObservations',
  'currency_detected',
  'unsupported_2000',
  'unsupported2000Evidence',
  'reason',
  'documentType',
  'assessment',
  'status',
  'observations',
  'suspiciousObservations',
  'limitations',
  'assessmentLimitations',
  'imageQuality',
  'warnings',
  'suspiciousEvidence',
  'denominationEvidence',
  'feature',
]);
const shapes = new WeakMap<
  object,
  { responseShape: string; contentType: string; fenced: boolean }
>();
const safePath = (path: PropertyKey[]) =>
  path.map((p) =>
    typeof p === 'number' ? p : knownKeys.has(String(p)) ? String(p) : '<unrecognized-key>',
  );
function at(raw: unknown, path: PropertyKey[]): unknown {
  let value = raw;
  for (const part of path) {
    if (!value || typeof value !== 'object') return undefined;
    value = (value as Record<PropertyKey, unknown>)[part];
  }
  return value;
}
function category(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number')
    return !Number.isFinite(value)
      ? 'non-finite number'
      : value < 0
        ? 'negative number'
        : value > 1
          ? 'number > 1'
          : 'number 0..1';
  if (typeof value === 'string')
    return value.length > 320 ? 'long string' : 'string (value omitted)';
  return typeof value;
}
export function logAiSchemaDiagnostic(
  trace: EvidenceTrace,
  raw: unknown,
  normalized: unknown,
  issues: z.ZodIssue[],
  stage = 'post_normalization',
) {
  const keys = raw && typeof raw === 'object' && !Array.isArray(raw) ? Object.keys(raw) : [];
  console.warn('[CurrencyAI AI Provider] schema-failure', {
    ...trace,
    category: 'AI_SCHEMA_ERROR',
    compatibilityCode: 'GEMINI_SCHEMA_ERROR',
    httpStatus: 200,
    parsedJson: true,
    ...(raw && typeof raw === 'object' ? shapes.get(raw) : undefined),
    ...(process.env.NODE_ENV === 'development' && process.env.CURRENCYAI_SCHEMA_DIAGNOSTICS === '1'
      ? { contentPreview: safeContentPreview(raw) }
      : {}),
    topLevelKeys: keys.map((k) => (knownKeys.has(k) ? k : '<unrecognized-key>')).slice(0, 20),
    normalizationStage: stage,
    zodIssues: issues
      .slice(0, 20)
      .map((i) => ({
        path: safePath(i.path),
        code: i.code,
        expected:
          'expected' in i
            ? i.expected
            : i.code === 'invalid_value'
              ? 'canonical enum'
              : i.code === 'unrecognized_keys'
                ? 'no unexpected properties'
                : 'canonical constraint',
        receivedType: category(at(normalized, i.path)),
        ...(i.path.at(-1) === 'confidence' &&
        typeof at(normalized, i.path) === 'number' &&
        Number.isFinite(at(normalized, i.path)) &&
        Number(at(normalized, i.path)) >= 0 &&
        Number(at(normalized, i.path)) <= 100
          ? { receivedPreview: at(normalized, i.path) }
          : {}),
        message:
          i.code === 'unrecognized_keys'
            ? 'Unexpected properties'
            : i.code === 'invalid_type'
              ? 'Wrong or missing type'
              : i.code === 'invalid_value'
                ? 'Invalid enum value'
                : 'Canonical constraint failed',
      })),
  });
}
export function logAiSchemaValid(trace: EvidenceTrace) {
  console.info('[CurrencyAI AI Provider] schema-valid', {
    ...trace,
    httpStatus: 200,
    parsedJson: true,
    normalizationStage: 'post_normalization',
  });
}

/** Diagnostic previews preserve contract enums/numerals only; observation text is omitted. */
export function safeContentPreview(raw: unknown): string {
  const copy = (value: unknown, depth = 0): unknown => {
    if (depth > 5) return '<depth limit>';
    if (Array.isArray(value)) return value.slice(0, 8).map((v) => copy(v, depth + 1));
    if (value && typeof value === 'object')
      return Object.fromEntries(
        Object.entries(value)
          .filter(([k]) => knownKeys.has(k))
          .slice(0, 20)
          .map(([k, v]) => [k, copy(v, depth + 1)]),
      );
    if (typeof value === 'string')
      return /^(10|20|50|100|200|500|2000|HIGH|MEDIUM|LOW|NORMAL_BANKNOTE|SPECIMEN_OR_SAMPLE|UNKNOWN|VISUALLY_CONSISTENT|SUSPICIOUS|UNABLE_TO_VERIFY|PERCENT|0\.\.100)$/.test(
        value,
      )
        ? value
        : '<string omitted>';
    if (typeof value === 'number')
      return Number.isFinite(value) &&
        ((value >= 0 && value <= 100) || [200, 500, 2000].includes(value))
        ? value
        : '<number omitted>';
    return typeof value === 'boolean' || value === null ? value : '<value omitted>';
  };
  return JSON.stringify(copy(raw)).slice(0, 2000);
}
export function logAiExtraction(
  trace: EvidenceTrace,
  parsed: unknown,
  contentType: string,
  fenced: boolean,
) {
  if (parsed && typeof parsed === 'object')
    shapes.set(parsed, { responseShape: 'choices[0].message.' + contentType, contentType, fenced });
  const topLevelKeys =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? Object.keys(parsed)
          .map((k) => (knownKeys.has(k) ? k : '<unrecognized-key>'))
          .slice(0, 20)
      : [];
  console.info('[CurrencyAI AI Provider] response-extracted', {
    ...trace,
    httpStatus: 200,
    parsedJson: true,
    responseShape: 'choices[0].message.' + contentType,
    contentType,
    fenced,
    topLevelKeys,
    ...(process.env.NODE_ENV === 'development' && process.env.CURRENCYAI_SCHEMA_DIAGNOSTICS === '1'
      ? { contentPreview: safeContentPreview(parsed) }
      : {}),
  });
}

export function logAiExtractionFailure(trace: EvidenceTrace) {
  console.warn('[CurrencyAI AI Provider] response-extraction-failure', {
    ...trace,
    httpStatus: 200,
    parsedJson: false,
    responseShape: 'choices[0].message:invalid-or-incomplete',
    category: 'AI_SCHEMA_ERROR',
    compatibilityCode: 'GEMINI_INVALID_RESPONSE',
  });
}
