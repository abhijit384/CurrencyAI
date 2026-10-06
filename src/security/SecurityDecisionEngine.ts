import { specimenDecision, isSpecimenDecision } from './SpecimenDecision';
import type { RecognitionDecision, VisualSecurityAnalysis } from '@/types/recognition';
import { isRecognitionSuccess } from '@/types/recognition';
const unavailable = (): VisualSecurityAnalysis => ({
  status: 'ANALYSIS_UNAVAILABLE',
  message:
    'Visual security analysis is currently unavailable. Denomination recognition is independent of this check.',
  features: [],
});
const statuses = ['PRESENT', 'ABSENT', 'UNCLEAR', 'NOT_TESTABLE_FROM_IMAGE'];
const features = [
  'layout',
  'numerals',
  'portrait',
  'ashoka_emblem',
  'number_panels',
  'thread_appearance',
  'identification_mark',
  'bleed_lines',
  'print_quality',
  'reproduction_artifacts',
  'microtext',
  'tactile',
  'uv',
  'watermark_transmitted',
  'color_shift_tilt',
];
export function isSecurityEvidence(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  const safe = (s: unknown) =>
    typeof s === 'string' &&
    s.length > 0 &&
    s.length <= 320 &&
    !/\b(real|fake|genuine|counterfeit|authenticated|authentic)\b/i.test(s);

  const rawAssessment = (v.securityAssessment ?? v.assessment) as string | undefined;
  if (
    !rawAssessment ||
    !['VISUALLY_CONSISTENT', 'SUSPICIOUS', 'UNABLE_TO_VERIFY', 'SPECIMEN_OR_SAMPLE'].includes(
      rawAssessment,
    )
  ) {
    return false;
  }

  if (
    v.documentType !== undefined &&
    !['NORMAL_BANKNOTE', 'SPECIMEN_OR_SAMPLE', 'UNKNOWN'].includes(String(v.documentType))
  )
    return false;
  if (v.denomination !== undefined && v.denomination !== null) {
    if (![10, 20, 50, 100, 200, 500, 2000].includes(Number(v.denomination))) {
      return false;
    }
  }

  if (v.imageQuality !== undefined) {
    if (!['GOOD', 'MARGINAL', 'POOR'].includes(String(v.imageQuality))) {
      return false;
    }
  }

  if (v.confidence !== undefined && !['HIGH', 'MEDIUM', 'LOW'].includes(String(v.confidence))) {
    return false;
  }

  if (v.observations !== undefined && !Array.isArray(v.observations)) {
    return false;
  }

  if (Array.isArray(v.observations)) {
    if (v.observations.length > 15) return false;
    for (const item of v.observations) {
      if (typeof item === 'string') {
        if (!safe(item)) return false;
      } else if (item && typeof item === 'object') {
        const o = item as Record<string, unknown>;
        if (typeof o.feature !== 'string' || !features.includes(o.feature)) return false;
        if (typeof o.status !== 'string' || !statuses.includes(o.status)) return false;
        if (!safe(o.reason)) return false;
        if (
          ['tactile', 'uv', 'watermark_transmitted', 'color_shift_tilt'].includes(o.feature) &&
          o.status !== 'NOT_TESTABLE_FROM_IMAGE'
        ) {
          return false;
        }
      } else {
        return false;
      }
    }
  }

  const warningsList = (v.warnings ?? v.limitations) as unknown;
  if (Array.isArray(warningsList)) {
    if (!warningsList.every(safe)) return false;
  }

  return true;
}

/** Secondary evidence never upgrades/changes denomination, including a Gemini-only 2000 guess. */
export function applySecurityEvidence(
  decision: RecognitionDecision,
  value: unknown,
  scanId?: string,
): RecognitionDecision {
  if (isSpecimenDecision(decision) || decision.status === 'INVALID_CURRENCY_NOTE') return decision;
  if (
    isSecurityEvidence(value) &&
    ((value as Record<string, unknown>).documentType === 'SPECIMEN_OR_SAMPLE' ||
      (value as Record<string, unknown>).securityAssessment === 'SPECIMEN_OR_SAMPLE' ||
      (value as Record<string, unknown>).assessment === 'SPECIMEN_OR_SAMPLE')
  )
    return specimenDecision(decision);
  if (!isSecurityEvidence(value) || !isRecognitionSuccess(decision))
    return { ...decision, visualSecurity: unavailable() };

  const v = value as Record<string, unknown>;
  const rawAssessment = (v.securityAssessment ?? v.assessment) as
    'VISUALLY_CONSISTENT' | 'SUSPICIOUS' | 'UNABLE_TO_VERIFY';
  const confidence = (v.confidence as 'HIGH' | 'MEDIUM' | 'LOW' | undefined) ?? 'HIGH';

  if (v.denomination === 2000 && (decision.finalDenomination as string) !== '2000') {
    return {
      ...decision,
      visualSecurity: {
        status: 'INSUFFICIENT_IMAGE',
        message: 'The visible information is not sufficient to assess the security features.',
        features: [],
      },
    };
  }

  const obsArray = Array.isArray(v.observations) ? v.observations : [];
  const reproduction = obsArray.some((o: unknown) =>
    typeof o === 'object' && o !== null
      ? (o as Record<string, unknown>).feature === 'reproduction_artifacts' &&
        (o as Record<string, unknown>).status === 'PRESENT'
      : typeof o === 'string' && (o as string).toLowerCase().includes('reproduction'),
  );

  let positiveObs: string[] = [];
  let suspiciousObs: string[] = [];
  const featuresList: {
    id: string;
    label: string;
    status: 'CONSISTENT' | 'REQUIRES_CHECK' | 'NOT_ASSESSED';
    detail: string;
  }[] = [];

  for (let i = 0; i < obsArray.length; i++) {
    const item = obsArray[i];
    if (typeof item === 'string') {
      if (rawAssessment === 'SUSPICIOUS') {
        suspiciousObs.push(item);
      } else {
        positiveObs.push(item);
      }
      featuresList.push({
        id: `obs_${i}`,
        label: `Observation ${i + 1}`,
        status: rawAssessment === 'SUSPICIOUS' ? 'REQUIRES_CHECK' : 'CONSISTENT',
        detail: item,
      });
    } else if (item && typeof item === 'object') {
      const o = item as { feature: string; status: string; reason: string };
      featuresList.push({
        id: o.feature,
        label: o.feature.replace(/_/g, ' '),
        status: (o.status === 'PRESENT' &&
        o.feature !== 'reproduction_artifacts' &&
        rawAssessment === 'VISUALLY_CONSISTENT'
          ? 'CONSISTENT'
          : o.status === 'ABSENT' ||
              (o.feature === 'reproduction_artifacts' && o.status === 'PRESENT')
            ? 'REQUIRES_CHECK'
            : 'NOT_ASSESSED') as 'CONSISTENT' | 'REQUIRES_CHECK' | 'NOT_ASSESSED',
        detail: o.reason,
      });
      if (o.status === 'PRESENT' && o.feature !== 'reproduction_artifacts') {
        positiveObs.push(o.reason);
      } else if (
        o.status === 'ABSENT' ||
        (o.feature === 'reproduction_artifacts' && o.status === 'PRESENT')
      ) {
        suspiciousObs.push(o.reason);
      }
    }
  }

  if (Array.isArray(v.denominationEvidence)) {
    positiveObs.push(...(v.denominationEvidence as string[]));
  }
  if (Array.isArray(v.suspiciousEvidence)) {
    suspiciousObs.push(...(v.suspiciousEvidence as string[]));
  }
  if (Array.isArray(v.suspiciousObservations)) {
    suspiciousObs.push(...(v.suspiciousObservations as string[]));
  }
  positiveObs = Array.from(new Set(positiveObs));
  suspiciousObs = Array.from(new Set(suspiciousObs));

  const limitations = Array.from(
    new Set([
      ...(Array.isArray(v.warnings) ? (v.warnings as string[]) : []),
      ...(Array.isArray(v.limitations) ? (v.limitations as string[]) : []),
    ]),
  );

  limitations.forEach((detail, index) => {
    featuresList.push({
      id: `limitation_${index}`,
      label: 'Limitation',
      status: 'NOT_ASSESSED' as const,
      detail,
    });
  });

  let assessment: 'VISUALLY_CONSISTENT' | 'SUSPICIOUS' | 'UNABLE_TO_VERIFY';
  let status: 'NO_OBVIOUS_ANOMALY' | 'NEEDS_FURTHER_CHECK' | 'INSUFFICIENT_IMAGE';
  let message: string;

  if (v.documentType === 'UNKNOWN') {
    assessment = 'UNABLE_TO_VERIFY';
    status = 'INSUFFICIENT_IMAGE';
    message = 'The image does not clearly show a normal banknote.';
  } else if (reproduction) {
    assessment = 'UNABLE_TO_VERIFY';
    status = 'INSUFFICIENT_IMAGE';
    message =
      'Please scan the physical banknote directly. A reproduction cannot be used for this visual security check.';
  } else if (rawAssessment === 'VISUALLY_CONSISTENT') {
    if (v.securityAssessment && Array.isArray(v.observations) && v.observations.length === 0) {
      assessment = 'UNABLE_TO_VERIFY';
      status = 'INSUFFICIENT_IMAGE';
      message = 'The visible information is not sufficient to assess the security features.';
    } else {
      assessment = 'VISUALLY_CONSISTENT';
      status = 'NO_OBVIOUS_ANOMALY';
      message =
        'The visible security features appear consistent with the expected note design. This visual check does not confirm authenticity.';
    }
  } else if (rawAssessment === 'SUSPICIOUS') {
    assessment = 'SUSPICIOUS';
    status = 'NEEDS_FURTHER_CHECK';
    message =
      'Suspicious visual features were detected. Please verify this note using additional security features or an appropriate authority.';
  } else {
    assessment = 'UNABLE_TO_VERIFY';
    status = 'INSUFFICIENT_IMAGE';
    message =
      'I could identify the denomination, but the visible information is not sufficient to assess the security features.';
  }

  const finalUserFacingStatus =
    assessment === 'VISUALLY_CONSISTENT'
      ? 'REAL'
      : assessment === 'SUSPICIOUS'
        ? 'FAKE'
        : 'UNABLE TO VERIFY';

  const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';
  if (isDev) {
    console.info('[CurrencyAI Security] final-result', {
      scanId,
      internalAssessment: assessment,
      userFacingStatus: finalUserFacingStatus,
    });
  }

  return {
    ...decision,
    visualSecurity: {
      documentType: v.documentType as import('@/types/recognition').DocumentType | undefined,
      assessment,
      confidence,
      status,
      message,
      observations: positiveObs,
      suspiciousObservations: suspiciousObs,
      limitations,
      features: featuresList,
    },
    securityAssessment: {
      assessment,
      confidence,
      observations: positiveObs,
      suspiciousObservations: suspiciousObs,
      limitations,
    },
  };
}
