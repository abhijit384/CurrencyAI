export type GeminiFailureCategory =
  | 'GEMINI_QUOTA_EXHAUSTED'
  | 'GEMINI_RATE_LIMITED'
  | 'GEMINI_TIMEOUT'
  | 'GEMINI_NETWORK_ERROR'
  | 'GEMINI_TEMPORARILY_UNAVAILABLE'
  | 'GEMINI_AUTH_ERROR'
  | 'GEMINI_INVALID_RESPONSE'
  | 'GEMINI_SCHEMA_ERROR'
  | 'GEMINI_MODEL_ERROR'
  | 'GEMINI_REQUEST_VALIDATION_ERROR'
  | 'GEMINI_CONFIGURATION_ERROR'
  | 'GEMINI_CANCELLED';

export type AiFailureCategory =
  | GeminiFailureCategory
  | 'AI_SCHEMA_ERROR'
  | 'AI_PROVIDER_ERROR'
  | 'AI_TIMEOUT'
  | 'AI_CONFIGURATION_ERROR';

export interface EvidenceTrace {
  scanId?: string;
  requestId?: string;
  operation?: 'denomination' | 'security' | 'support';
  provider?: 'openrouter' | 'gemini' | 'groq';
  providerPosition?: number;
  model?: string;
}
export function classifyGeminiHttp(status: number): GeminiFailureCategory {
  if (status === 429) return 'GEMINI_RATE_LIMITED';
  if (status === 401 || status === 403) return 'GEMINI_AUTH_ERROR';
  if (status === 404) return 'GEMINI_MODEL_ERROR';
  if (status === 408 || status === 504) return 'GEMINI_TIMEOUT';
  if (status >= 500) return 'GEMINI_TEMPORARILY_UNAVAILABLE';
  return 'GEMINI_REQUEST_VALIDATION_ERROR';
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
const rateWindow =
  /per[\s_-]*(?:\d+[\s_-]*)?(?:second|minute)|\b(?:RPM|TPM|RPS|TPS)\b|rate[\s_-]*limit|too many requests/i;
const longQuotaWindow = /per[\s_-]*(?:day|month)|\b(?:daily|monthly|RPD|TPD)\b/i;
const depletedQuota =
  /quota[\s_-]*(?:has been[\s_-]*)?(?:exhausted|depleted)|(?:exhausted|depleted)[\s_-]*(?:your[\s_-]*)?quota|(?:credits?|budget|balance)[\s_-]*(?:has been[\s_-]*)?(?:exhausted|depleted)|insufficient[\s_-]*(?:quota|credits?|balance)/i;
const exceededQuota =
  /quota[\s_-]*(?:has been[\s_-]*)?exceeded|exceeded\s+(?:your\s+)?(?:current\s+)?quota|out of quota/i;

/** Inspect only provider error fields. Never return/log its message, details or metadata. */
export function classifyGeminiProviderFailure(
  httpStatus: number,
  payload: unknown,
): { category: GeminiFailureCategory; retryable: boolean } {
  const envelope = record(payload);
  const error = record(envelope.error ?? envelope);
  const status = text(error.status).toUpperCase();
  // Documentation URLs (e.g. /rate-limits) are not evidence of a minute-rate limit.
  const message = text(error.message).replace(/https?:\/\/\S+/gi, '');
  const details = Array.isArray(error.details) ? error.details.map(record) : [];
  const reasons = [
    text(error.reason),
    status,
    text(error.code),
    ...details
      .filter((detail) => text(detail['@type']).endsWith('/google.rpc.ErrorInfo'))
      .map((detail) => text(detail.reason)),
  ].map((reason) => reason.toUpperCase());
  const violations = details
    .filter((detail) => text(detail['@type']).endsWith('/google.rpc.QuotaFailure'))
    .flatMap((detail) => (Array.isArray(detail.violations) ? detail.violations.map(record) : []));
  // ErrorInfo metadata can identify the quota even when QuotaFailure is absent.
  const quotaMetadata = details
    .filter((detail) => text(detail['@type']).endsWith('/google.rpc.ErrorInfo'))
    .map((detail) => record(detail.metadata));
  const quotaDescriptions = [
    ...violations.map((violation) =>
      [violation.quotaId, violation.quotaMetric, violation.description].map(text).join(' '),
    ),
    ...quotaMetadata.map((metadata) =>
      [metadata.quota_limit, metadata.quota_metric].map(text).join(' '),
    ),
  ];
  const zeroQuota =
    violations.some((violation) => violation.quotaValue === 0 || violation.quotaValue === '0') ||
    quotaMetadata.some(
      (metadata) => metadata.quota_limit_value === 0 || metadata.quota_limit_value === '0',
    );
  const quotaReason = reasons.some((reason) =>
    [
      'QUOTA_EXHAUSTED',
      'QUOTA_EXCEEDED',
      'DAILY_LIMIT_EXCEEDED',
      'DAILY_QUOTA_EXCEEDED',
      'INSUFFICIENT_QUOTA',
      'CREDIT_EXHAUSTED',
    ].includes(reason),
  );
  const quotaMentioned =
    quotaReason ||
    status === 'RESOURCE_EXHAUSTED' ||
    violations.length > 0 ||
    /quota|credits?|budget|balance/i.test(message);
  const hardQuota =
    zeroQuota ||
    reasons.includes('QUOTA_EXHAUSTED') ||
    reasons.includes('CREDIT_EXHAUSTED') ||
    depletedQuota.test(message) ||
    quotaDescriptions.some(
      (description) => depletedQuota.test(description) || longQuotaWindow.test(description),
    ) ||
    (quotaMentioned && (longQuotaWindow.test(message) || /\blimit\s*:\s*0\b/i.test(message))) ||
    reasons.some((reason) =>
      ['DAILY_LIMIT_EXCEEDED', 'DAILY_QUOTA_EXCEEDED', 'INSUFFICIENT_QUOTA'].includes(reason),
    );
  const rateLimited =
    reasons.some((reason) =>
      ['RATE_LIMIT_EXCEEDED', 'RATE_LIMITED', 'TOO_MANY_REQUESTS'].includes(reason),
    ) ||
    quotaDescriptions.some((description) => rateWindow.test(description)) ||
    rateWindow.test(message);
  // Daily/zero/depleted quota wins even if RetryInfo also suggests a short delay.
  if (
    hardQuota ||
    (!rateLimited && (quotaReason || violations.length > 0 || exceededQuota.test(message)))
  )
    return { category: 'GEMINI_QUOTA_EXHAUSTED', retryable: false };
  if (rateLimited || status === 'RESOURCE_EXHAUSTED')
    return { category: 'GEMINI_RATE_LIMITED', retryable: true };

  // A specific provider status also takes precedence over a generic HTTP 503.
  if (status === 'UNAUTHENTICATED' || status === 'PERMISSION_DENIED')
    return { category: 'GEMINI_AUTH_ERROR', retryable: false };
  if (status === 'NOT_FOUND') return { category: 'GEMINI_MODEL_ERROR', retryable: false };
  if (status === 'INVALID_ARGUMENT' || status === 'FAILED_PRECONDITION')
    return { category: 'GEMINI_REQUEST_VALIDATION_ERROR', retryable: false };
  if (status === 'DEADLINE_EXCEEDED') return { category: 'GEMINI_TIMEOUT', retryable: true };
  if (status === 'UNAVAILABLE')
    return { category: 'GEMINI_TEMPORARILY_UNAVAILABLE', retryable: true };
  return {
    category: classifyGeminiHttp(httpStatus),
    retryable: [429, 502, 503, 504, 408].includes(httpStatus),
  };
}
export function logGeminiFailure(
  trace: EvidenceTrace,
  category: GeminiFailureCategory,
  httpStatus: number | null,
  retryable: boolean,
  elapsedMs: number,
  retryCount = 0,
) {
  const provider =
    trace.provider ?? (process.env.AI_SECURITY_PROVIDER === 'openrouter' ? 'openrouter' : 'gemini');
  const model =
    trace.model ??
    (provider === 'openrouter'
      ? (process.env.OPENROUTER_MODEL ?? 'UNCONFIGURED')
      : (process.env.GEMINI_MODEL ?? 'gemini-3.6-flash'));
  const prefix =
    provider !== 'gemini' || trace.providerPosition
      ? '[CurrencyAI AI Provider]'
      : '[CurrencyAI Gemini]';
  console.warn(category === 'GEMINI_QUOTA_EXHAUSTED' ? prefix : `${prefix} failure`, {
    ...trace,
    provider,
    model,
    category:
      provider === 'openrouter'
        ? category === 'GEMINI_SCHEMA_ERROR'
          ? 'AI_SCHEMA_ERROR'
          : category === 'GEMINI_TIMEOUT'
            ? 'AI_TIMEOUT'
            : 'AI_PROVIDER_ERROR'
        : category,
    ...(provider === 'openrouter' ? { compatibilityCode: category } : {}),
    httpStatus,
    retryable,
    elapsedMs,
    retryCount,
  });
}
