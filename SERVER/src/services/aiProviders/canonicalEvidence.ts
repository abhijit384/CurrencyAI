import {
  normalizeDenominationSecurityJson,
  normalizeGeminiSecurityJson,
  normalizeOpenRouterSecurityJson,
} from '../geminiResponseBoundary.js';
import {
  denominationOutputSchema,
  securityAssessmentSubSchema,
} from '../../validators/denominationAssessment.js';
import { documentTypeSchema, parseSecurityOutput } from '../../validators/security.js';

function conservativeSecurity<
  T extends {
    confidence?: string;
    documentType?: string;
    assessment?: string;
    securityAssessment?: string;
  },
>(security: T): T {
  if (
    security.documentType !== 'NORMAL_BANKNOTE' ||
    !['HIGH', 'MEDIUM'].includes(security.confidence ?? '')
  ) {
    if (security.assessment === 'VISUALLY_CONSISTENT') security.assessment = 'UNABLE_TO_VERIFY';
    if (security.securityAssessment === 'VISUALLY_CONSISTENT')
      security.securityAssessment = 'UNABLE_TO_VERIFY';
  }
  return security;
}

/** All three vendors cross the same strict boundary before an attempt can win. */
export function validateCanonicalEvidence(
  raw: unknown,
  provider: 'gemini' | 'groq' | 'openrouter',
  operation: 'denomination' | 'security',
) {
  if (operation === 'security') {
    const normalized =
      provider === 'gemini'
        ? normalizeGeminiSecurityJson(raw)
        : normalizeOpenRouterSecurityJson(raw);
    documentTypeSchema.parse((normalized as Record<string, unknown> | null)?.documentType);
    const parsed = parseSecurityOutput(normalized);
    if (parsed.imageQuality === 'POOR' && parsed.securityAssessment === 'VISUALLY_CONSISTENT')
      parsed.securityAssessment = 'UNABLE_TO_VERIFY';
    return conservativeSecurity(parsed);
  }
  const normalized = normalizeDenominationSecurityJson(raw, provider);
  // Preserve the existing rule: malformed OPTIONAL security cannot erase valid denomination.
  if (normalized && typeof normalized === 'object') {
    const value = normalized as Record<string, unknown>;
    for (const holder of [value, value.denominationAssessment]) {
      if (!holder || typeof holder !== 'object') continue;
      const record = holder as Record<string, unknown>;
      if (
        record.securityAssessment !== undefined &&
        !securityAssessmentSubSchema.safeParse(record.securityAssessment).success
      )
        delete record.securityAssessment;
    }
  }
  const parsed = denominationOutputSchema.parse(normalized);
  for (const holder of [parsed, parsed.denominationAssessment])
    if (holder.securityAssessment) conservativeSecurity(holder.securityAssessment);
  return parsed;
}
