import {
  MODEL_CLASSES,
  type DenominationAssessment,
  type ModelPrediction,
  type VisualSecurityAssessmentResult,
} from '@/types/recognition';

export function isVisualSecurityAssessment(
  value: unknown,
): value is VisualSecurityAssessmentResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  if (
    !['VISUALLY_CONSISTENT', 'SUSPICIOUS', 'UNABLE_TO_VERIFY', 'SPECIMEN_OR_SAMPLE'].includes(
      String(v.assessment),
    )
  )
    return false;
  if (
    v.documentType !== undefined &&
    !['NORMAL_BANKNOTE', 'SPECIMEN_OR_SAMPLE', 'UNKNOWN'].includes(String(v.documentType))
  )
    return false;
  if (v.confidence !== undefined && !['HIGH', 'MEDIUM', 'LOW'].includes(String(v.confidence)))
    return false;
  if (
    Object.keys(v).some(
      (key) =>
        ![
          'documentType',
          'assessment',
          'confidence',
          'observations',
          'suspiciousObservations',
          'limitations',
        ].includes(key),
    )
  )
    return false;
  return ['observations', 'suspiciousObservations', 'limitations'].every(
    (key) =>
      v[key] === undefined ||
      (Array.isArray(v[key]) &&
        v[key].length <= 15 &&
        v[key].every(
          (item) =>
            typeof item === 'string' &&
            item.trim().length > 0 &&
            item.length <= 320 &&
            !/\b(real|fake|genuine|counterfeit|authenticated|authentic)\b/i.test(item),
        )),
  );
}

/** Strict boundary; security-analysis denomination guesses are never passed here. */
export function isDenominationAssessment(value: unknown): value is DenominationAssessment {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (v.securityAssessment !== undefined && !isVisualSecurityAssessment(v.securityAssessment))
    return false;

  const allowedKeys = new Set([
    'confidence',
    'detected',
    'denomination',
    'visibleEvidence',
    'evidence',
    'visibleNumeral',
    'securityAssessment',
  ]);
  for (const k of Object.keys(v)) {
    if (!allowedKeys.has(k)) return false;
  }

  if (v.confidence !== 'HIGH' && v.confidence !== 'MEDIUM' && v.confidence !== 'LOW') {
    return false;
  }

  const denom = v.denomination !== undefined ? v.denomination : v.detected;
  if (v.denomination !== undefined && v.detected !== undefined && v.denomination !== v.detected)
    return false;
  if (denom === undefined) return false;
  if (denom !== null && ![10, 20, 50, 100, 200, 500, 2000].includes(denom as number)) {
    return false;
  }

  if (v.visibleNumeral !== undefined && v.visibleNumeral !== null) {
    if (
      typeof v.visibleNumeral !== 'string' ||
      !/^(10|20|50|100|200|500|2000)$/.test(v.visibleNumeral)
    ) {
      return false;
    }
    if (denom !== null && Number(v.visibleNumeral) !== denom) return false;
  }

  const evidenceList = (Array.isArray(v.evidence) ? v.evidence : v.visibleEvidence) as unknown;
  if (!Array.isArray(evidenceList) || evidenceList.length > 8) return false;
  if (
    !evidenceList.every(
      (s) =>
        typeof s === 'string' &&
        s.trim().length > 0 &&
        s.length <= 320 &&
        !/\b(real|fake|genuine|counterfeit|authenticated|authentic)\b/i.test(s),
    )
  ) {
    return false;
  }

  return true;
}

export function getAssessmentDenomination(
  assessment: DenominationAssessment | null | undefined,
): number | null {
  if (!assessment) return null;
  return assessment.denomination !== undefined
    ? (assessment.denomination ?? null)
    : (assessment.detected ?? null);
}

export function getAssessmentEvidence(
  assessment: DenominationAssessment | null | undefined,
): string[] {
  if (!assessment) return [];
  const list = assessment.evidence ?? assessment.visibleEvidence ?? [];
  return Array.isArray(list) ? list : [];
}
export function predictionSeparation(prediction: ModelPrediction | null) {
  if (
    !prediction ||
    !Number.isFinite(prediction.confidence) ||
    prediction.scores.length !== MODEL_CLASSES.length ||
    Math.abs(prediction.scores.reduce((sum, score) => sum + score, 0) - 1) > 0.05 ||
    prediction.scores.some((s) => !Number.isFinite(s) || s < 0 || s > 1)
  )
    return null;
  const ranked = prediction.scores
    .map((score, index) => ({ className: MODEL_CLASSES[index], score }))
    .sort((a, b) => b.score - a.score);
  const top1 = ranked[0];
  const top2 = ranked[1];
  if (
    !top1 ||
    !top2 ||
    top1.className !== prediction.className ||
    MODEL_CLASSES[prediction.classIndex] !== prediction.className ||
    Math.abs(top1.score - prediction.confidence) > 0.01
  )
    return null;
  return { top1, top2, margin: top1.score - top2.score };
}
