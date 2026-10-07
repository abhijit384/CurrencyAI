import type { z } from 'zod';
import { analyzeDenominationEvidence } from './denominationEvidenceService.js';
import { analyzeVisualSecurity } from './visualSecurityService.js';
import { imageSchema } from '../validators/security.js';
import type { GeminiFailureCategory } from './geminiFailure.js';
import { trackGeminiOperation } from './geminiUsage.js';
import { webHasMultipleNotes } from './webNoteRegions.js';
import { MULTIPLE_NOTE_MESSAGE } from './noteRegions.js';
export type WebStatus = 'REAL' | 'FAKE' | 'SPECIMEN' | 'UNABLE_TO_VERIFY' | 'INVALID' | 'MULTIPLE_NOTES';
export interface WebScanResult {
  scanId: string;
  denomination: number | null;
  unsupported_2000?: boolean;
  status: WebStatus;
  reasons: string[];
  limitations: string[];
  message: string;
}
const unknownQuality = {
  acceptable: false,
  blurScore: null,
  brightness: 'unknown' as const,
  contrast: 'unknown' as const,
  glareDetected: false,
  multipleNotesLikely: false,
  noteCoverage: null,
  perspectiveAcceptable: null,
  reasonCodes: ['WEB_NATIVE_QUALITY_NOT_AVAILABLE'],
};
export async function scanWebImage(
  front: z.infer<typeof imageSchema>,
  scanId: string,
  signal: AbortSignal,
): Promise<WebScanResult> {
  // Browser has no native TFLite/OCR. Never invent scores or route through Android's evidence gate.
  const base: WebScanResult = {
    scanId,
    denomination: null,
    status: 'UNABLE_TO_VERIFY',
    reasons: [],
    limitations: [],
    message: 'The denomination could not be resolved. Try a clearer photo.',
  };
  let failure: GeminiFailureCategory | undefined;
  if (await webHasMultipleNotes(front.imageBase64))
    return { ...base, status: 'MULTIPLE_NOTES', reasons: [MULTIPLE_NOTE_MESSAGE], message: MULTIPLE_NOTE_MESSAGE };
  const output = await trackGeminiOperation(() =>
    analyzeDenominationEvidence(
      { front, predictions: [], ocr: null, quality: unknownQuality },
      (reason) => {
        failure = reason as GeminiFailureCategory;
      },
      { scanId, operation: 'denomination' },
      signal,
      { retryDelayMs: 2000 },
    ),
  );
  if (signal.aborted) throw new Error('WEB_SCAN_CANCELLED');
  if (!output) {
    const messages: Partial<Record<GeminiFailureCategory, string>> = {
      GEMINI_TEMPORARILY_UNAVAILABLE:
        'Gemini is temporarily busy. Your note was not assessed. Please try again shortly.',
      GEMINI_QUOTA_EXHAUSTED:
        'The analysis provider quota is exhausted. Your note was not assessed. Please try again after the quota resets.',
      GEMINI_RATE_LIMITED:
        'The analysis provider is receiving too many requests. Please wait before scanning again.',
      GEMINI_TIMEOUT: 'The analysis provider did not respond in time. Please try again.',
      GEMINI_NETWORK_ERROR:
        'The server could not connect to the analysis provider. Please try again shortly.',
      GEMINI_AUTH_ERROR:
        'The analysis provider rejected the server API credentials. Please contact support.',
    };
    return {
      ...base,
      message: (failure && messages[failure]) || 'Analysis is unavailable. Please try again later.',
    };
  }
  const a = output.denominationAssessment;
  const value = a.denomination ?? a.detected ?? null;
  // An explicit unsupported denomination can never enter supported-note security analysis.
  if (value === 2000 || a.visibleNumeral === '2000')
    return {
      ...base,
      status: 'INVALID',
      unsupported_2000: true,
      message: '₹2000 is unsupported by CurrencyAI.',
      reasons: ['₹2000 is not a supported normal denomination.'],
    };
  const supported = [10, 20, 50, 100, 200, 500];
  const facts = [
    ...new Set((a.evidence ?? a.visibleEvidence ?? []).map((s) => s.trim()).filter(Boolean)),
  ];
  const marked = output.securityAssessment ?? a.securityAssessment;
  if (marked?.documentType === 'SPECIMEN_OR_SAMPLE')
    return {
      ...base,
      status: 'SPECIMEN',
      denomination:
        value &&
        supported.includes(value) &&
        a.confidence === 'HIGH' &&
        a.visibleNumeral === String(value) &&
        facts.length >= 2
          ? value
          : null,
      reasons: marked.suspiciousObservations?.length
        ? marked.suspiciousObservations
        : marked.observations,
      limitations: marked.limitations ?? [],
      message: 'This is not valid circulating currency.',
    };
  if (
    !value ||
    !supported.includes(value) ||
    a.confidence !== 'HIGH' ||
    a.visibleNumeral !== String(value) ||
    facts.length < 2
  )
    return base;
  base.denomination = value;
  const combined = output.securityAssessment ?? a.securityAssessment;
  let security:
    | {
        documentType?: string;
        assessment: string;
        observations: string[];
        suspiciousObservations?: string[];
        limitations?: string[];
      }
    | undefined = combined;
  if (!security) {
    const direct = await trackGeminiOperation(() =>
      analyzeVisualSecurity(
        {
          front,
          denomination: String(value) as '10' | '20' | '50' | '100' | '200' | '500',
          confidence: 0,
          ocr: null,
          quality: unknownQuality,
        },
        undefined,
        { scanId, operation: 'security' },
        signal,
      ),
    );
    if (direct)
      security = {
        documentType: direct.documentType,
        assessment: direct.securityAssessment,
        observations: direct.observations.map((o) => o.reason),
        suspiciousObservations: direct.suspiciousObservations ?? direct.suspiciousEvidence,
        limitations: direct.warnings,
      };
  }
  if (signal.aborted) throw new Error('WEB_SCAN_CANCELLED');
  if (!security)
    return {
      ...base,
      message: 'Denomination identified. Visual security analysis could not be completed.',
    };
  const status: WebStatus =
    security.documentType === 'SPECIMEN_OR_SAMPLE'
      ? 'SPECIMEN'
      : security.documentType !== 'NORMAL_BANKNOTE'
        ? 'UNABLE_TO_VERIFY'
        : security.assessment === 'VISUALLY_CONSISTENT'
          ? 'REAL'
          : security.assessment === 'SUSPICIOUS'
            ? 'FAKE'
            : 'UNABLE_TO_VERIFY';
  return {
    ...base,
    status,
    reasons:
      status === 'REAL'
        ? security.observations
        : security.suspiciousObservations?.length
          ? security.suspiciousObservations
          : security.observations,
    limitations: security.limitations ?? [],
    message:
      status === 'SPECIMEN'
        ? 'This is not valid circulating currency.'
        : status === 'UNABLE_TO_VERIFY'
          ? 'Visible features could not be verified.'
          : 'Automated visual assessment — not a guarantee of authenticity.',
  };
}
