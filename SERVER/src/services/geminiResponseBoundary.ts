function normalizeVisualText(text: unknown) {
  return typeof text !== 'string'
    ? text
    : text.replace(/\b(real|fake|genuine|counterfeit|authenticated|authentic)\b/gi, (word) =>
        /^(real|genuine|authentic)$/i.test(word)
          ? 'standard'
          : /^(fake|counterfeit)$/i.test(word)
            ? 'anomalous'
            : 'observed',
      );
}

/** Formatting only: never repair incomplete JSON or supply critical evidence fields. */
export function parseGeminiJson(text: unknown): unknown {
  if (text && typeof text === 'object' && !Array.isArray(text)) return text;
  if (typeof text !== 'string') throw new SyntaxError('Invalid JSON representation');
  const trimmed = text.trim().replace(/^\uFEFF/, '');
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return JSON.parse(fenced ? fenced[1]! : trimmed) as unknown;
}
/** Preserve existing visual safety corrections, then require the canonical strict schema. */
export function normalizeGeminiSecurityJson(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const value = { ...(raw as Record<string, unknown>) };
  if (Array.isArray(value.observations)) {
    const seen = new Set<string>();
    value.observations = value.observations.flatMap((obs) => {
      if (!obs || typeof obs !== 'object' || Array.isArray(obs)) return [obs];
      const item = { ...(obs as Record<string, unknown>) };
      if (typeof item.feature === 'string') {
        if (seen.has(item.feature)) return [];
        seen.add(item.feature);
        if (['tactile', 'uv', 'watermark_transmitted', 'color_shift_tilt'].includes(item.feature))
          item.status = 'NOT_TESTABLE_FROM_IMAGE';
      }
      item.reason = normalizeVisualText(item.reason);
      return [item];
    });
  }
  for (const key of [
    'denominationEvidence',
    'suspiciousEvidence',
    'warnings',
    'suspiciousObservations',
  ])
    if (Array.isArray(value[key])) value[key] = value[key].map(normalizeVisualText);
  return value;
}

/** Unambiguous representations only. Unmarked out-of-range values remain invalid. */
export function normalizeOpenRouterProbability(value: unknown, scale?: unknown): unknown {
  const declaredPercent = scale === 'PERCENT' || scale === '0..100';
  const explicitPercent = typeof value === 'string' && /^\d+(?:\.\d+)?%$/.test(value);
  const numericString = typeof value === 'string' && /^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(value);
  const declaredString =
    declaredPercent && typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value);
  const numeric = explicitPercent
    ? Number(value.slice(0, -1))
    : numericString || declaredString
      ? Number(value)
      : value;
  if (typeof numeric !== 'number' || !Number.isFinite(numeric)) return value;
  const probability = declaredPercent || explicitPercent ? numeric / 100 : numeric;
  return probability >= 0 && probability <= 1 ? probability : value;
}

function normalizeConfidence(value: unknown, scale: unknown): unknown {
  const probability = normalizeOpenRouterProbability(value, scale);
  if (
    typeof probability !== 'number' ||
    !Number.isFinite(probability) ||
    probability < 0 ||
    probability > 1
  )
    return value;
  // Existing mobile/web evidence API uses HIGH/MEDIUM/LOW; do not change it.
  return probability >= 0.9 ? 'HIGH' : probability >= 0.7 ? 'MEDIUM' : 'LOW';
}

/** Same narrow confidence adapter for the dedicated OpenRouter security response. */
export function normalizeOpenRouterSecurityJson(raw: unknown): unknown {
  const normalized = normalizeGeminiSecurityJson(raw);
  if (!normalized || typeof normalized !== 'object' || Array.isArray(normalized)) return normalized;
  const value = { ...(normalized as Record<string, unknown>) };
  if ('confidence' in value)
    value.confidence = normalizeConfidence(value.confidence, value.confidenceScale);
  if (value.confidenceScale === 'PERCENT' || value.confidenceScale === '0..100')
    delete value.confidenceScale;
  return value;
}
function normalizeValue(value: unknown): unknown {
  return typeof value === 'string' && /^(10|20|50|100|200|500|2000)$/.test(value)
    ? Number(value)
    : value;
}
/** Known provider aliases only: never invent evidence/numerals or discard unknown keys. */
function normalizeRecord(raw: Record<string, unknown>): Record<string, unknown> {
  const value = { ...raw };
  for (const key of ['denomination', 'detected'])
    if (key in value) value[key] = normalizeValue(value[key]);
  if ('confidence' in value)
    value.confidence = normalizeConfidence(value.confidence, value.confidenceScale);
  if (value.confidenceScale === 'PERCENT' || value.confidenceScale === '0..100')
    delete value.confidenceScale;
  if (
    !('evidence' in value) &&
    !('visibleEvidence' in value) &&
    Array.isArray(value.visibleObservations)
  ) {
    value.evidence = value.visibleObservations;
    delete value.visibleObservations;
  }
  return value;
}

/** Apply the existing visual prose policy to optional combined security, without changing decisions. */
export function normalizeDenominationSecurityJson(
  raw: unknown,
  provider: 'gemini' | 'openrouter' | 'groq' = 'gemini',
): unknown {
  if (provider === 'gemini') return normalizeCanonicalDenominationSecurityJson(raw);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const value = { ...(raw as Record<string, unknown>) };
  const flatKeys = [
    'denomination',
    'detected',
    'confidence',
    'confidenceScale',
    'visibleNumeral',
    'evidence',
    'visibleEvidence',
    'visibleObservations',
  ];
  if (!('denominationAssessment' in value) && flatKeys.some((k) => k in value)) {
    const flat = Object.fromEntries(flatKeys.filter((k) => k in value).map((k) => [k, value[k]]));
    value.denominationAssessment = normalizeRecord(flat);
    for (const key of flatKeys) delete value[key];
  } else if (
    value.denominationAssessment &&
    typeof value.denominationAssessment === 'object' &&
    !Array.isArray(value.denominationAssessment)
  ) {
    value.denominationAssessment = normalizeRecord(
      value.denominationAssessment as Record<string, unknown>,
    );
  }
  // A positive explicit unsupported marker wins over a suggested supported value.
  const da = value.denominationAssessment as Record<string, unknown> | undefined;
  const unsupported =
    value.unsupported_2000 === true ||
    value.unsupported_2000 === 'true' ||
    value.unsupported2000Evidence === true ||
    (da &&
      [da.denomination, da.detected, da.visibleNumeral].some((v) => v === 2000 || v === '2000'));
  if (da && typeof da === 'object' && unsupported) {
    da.denomination = 2000;
    if ('detected' in da) da.detected = 2000;
    da.visibleNumeral = '2000';
  }
  if (
    value.unsupported_2000 === true ||
    value.unsupported_2000 === false ||
    value.unsupported_2000 === 'true' ||
    value.unsupported_2000 === 'false'
  )
    delete value.unsupported_2000;
  if (typeof value.unsupported2000Evidence === 'boolean') delete value.unsupported2000Evidence;
  // Background cannot carry a supported denomination; preserve contradiction as a validation error.
  if (
    !unsupported &&
    value.currency_detected === false &&
    da &&
    (da.denomination ?? da.detected) != null
  )
    return value;
  if (typeof value.currency_detected === 'boolean') delete value.currency_detected;
  for (const holder of [value, value.denominationAssessment]) {
    if (!holder || typeof holder !== 'object' || Array.isArray(holder)) continue;
    const record = holder as Record<string, unknown>;
    const rawSecurity = record.securityAssessment;
    if (!rawSecurity || typeof rawSecurity !== 'object' || Array.isArray(rawSecurity)) continue;
    const security = { ...(rawSecurity as Record<string, unknown>) };
    if (!('assessment' in security) && typeof security.status === 'string') {
      security.assessment = security.status;
      delete security.status;
    }
    if (!('limitations' in security) && Array.isArray(security.assessmentLimitations)) {
      security.limitations = security.assessmentLimitations;
      delete security.assessmentLimitations;
    }
    if (!('observations' in security) && Array.isArray(security.visibleObservations)) {
      security.observations = security.visibleObservations;
      delete security.visibleObservations;
    }
    if ('confidence' in security)
      security.confidence = normalizeConfidence(security.confidence, security.confidenceScale);
    if (security.confidenceScale === 'PERCENT' || security.confidenceScale === '0..100')
      delete security.confidenceScale;
    if (
      !('documentType' in security) &&
      ['NORMAL_BANKNOTE', 'SPECIMEN_OR_SAMPLE', 'UNKNOWN'].includes(String(value.documentType))
    )
      security.documentType = value.documentType;
    for (const key of ['observations', 'suspiciousObservations', 'limitations'])
      if (Array.isArray(security[key])) security[key] = security[key].map(normalizeVisualText);
    record.securityAssessment = security;
  }
  if (
    value.securityAssessment &&
    ['NORMAL_BANKNOTE', 'SPECIMEN_OR_SAMPLE', 'UNKNOWN'].includes(String(value.documentType))
  )
    delete value.documentType;
  return value;
}

function normalizeCanonicalDenominationSecurityJson(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const value = { ...(raw as Record<string, unknown>) };
  if (
    value.denominationAssessment &&
    typeof value.denominationAssessment === 'object' &&
    !Array.isArray(value.denominationAssessment)
  )
    value.denominationAssessment = { ...(value.denominationAssessment as Record<string, unknown>) };
  for (const holder of [value, value.denominationAssessment]) {
    if (!holder || typeof holder !== 'object' || Array.isArray(holder)) continue;
    const record = holder as Record<string, unknown>;
    const rawSecurity = record.securityAssessment;
    if (!rawSecurity || typeof rawSecurity !== 'object' || Array.isArray(rawSecurity)) continue;
    const security = { ...(rawSecurity as Record<string, unknown>) };
    for (const key of ['observations', 'suspiciousObservations', 'limitations'])
      if (Array.isArray(security[key])) security[key] = security[key].map(normalizeVisualText);
    record.securityAssessment = security;
  }
  return value;
}
