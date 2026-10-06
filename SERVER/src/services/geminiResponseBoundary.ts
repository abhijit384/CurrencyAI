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
export function parseGeminiJson(text: string): unknown {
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

/** Apply the existing visual prose policy to optional combined security, without changing decisions. */
export function normalizeDenominationSecurityJson(raw: unknown): unknown {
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
