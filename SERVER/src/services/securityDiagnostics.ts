import { env } from '../config/env.js';
import type { EvidenceTrace } from './geminiFailure.js';
import type { parseSecurityOutput } from '../validators/security.js';

/** Whitelisted evidence text only, with secret/Base64 redaction as a final logging guard. */
export function logSecurityEvidence(
  trace: EvidenceTrace,
  evidence: ReturnType<typeof parseSecurityOutput>,
) {
  if (env.NODE_ENV !== 'development') return;
  const safeText = (value: string) => {
    const redacted = env.GEMINI_API_KEY
      ? value.split(env.GEMINI_API_KEY).join('[redacted]')
      : value;
    return redacted
      .replace(/data:image\/\S+/gi, '[redacted image]')
      .replace(/AIza[A-Za-z0-9_-]{20,}/g, '[redacted key]')
      .replace(/[A-Za-z0-9+/]{80,}={0,2}/g, '[redacted data]');
  };
  console.info('[CurrencyAI Security Evidence]', {
    scanId: trace.scanId,
    documentType: evidence.documentType ?? null,
    assessment: evidence.securityAssessment,
    confidence: evidence.confidence ?? 'HIGH',
    observations: evidence.observations.map(({ feature, status, reason }) => ({
      feature,
      status,
      reason: safeText(reason),
    })),
    suspiciousObservations: (evidence.suspiciousObservations ?? evidence.suspiciousEvidence).map(
      safeText,
    ),
    limitations: evidence.warnings.map(safeText),
  });
}
