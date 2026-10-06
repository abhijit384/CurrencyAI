import type { VisualSecurityAnalysis } from '@/types/recognition';

/** Presentation only. Keep the analysis order and wording; never manufacture supporting facts. */
export function conciseResultReasons(reasons: readonly string[] | undefined, limit = 3): string[] {
  if (limit <= 0) return [];
  const seen = new Set<string>();
  const selected: string[] = [];
  for (const reason of reasons ?? []) {
    if (typeof reason !== 'string') continue;
    const text = reason
      .replace(/^[\s✓✗•]+/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (
      !text ||
      /^(?:\{|\[)|\b(?:TFLite|OCR|Gemini|ROI|HTTP|API|confidence|SUCCESS_BY_\w+)\b/i.test(text)
    )
      continue;
    const key = text
      .toLocaleLowerCase()
      .replace(/[.,!?:;]/g, '')
      .replace(/\b(?:the|a|an)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (seen.has(key)) continue;
    seen.add(key);
    selected.push(text);
    if (selected.length >= limit) break;
  }
  return selected;
}

export function resultReasons(security: VisualSecurityAnalysis | undefined): string[] {
  if (
    security?.documentType === 'SPECIMEN_OR_SAMPLE' ||
    security?.assessment === 'SPECIMEN_OR_SAMPLE'
  )
    return conciseResultReasons(security.suspiciousObservations);
  if (security?.assessment === 'VISUALLY_CONSISTENT')
    return conciseResultReasons(
      security.observations?.length
        ? security.observations
        : security.features
            .filter((feature) => feature.status === 'CONSISTENT')
            .map((feature) => feature.detail),
    );
  if (security?.assessment === 'SUSPICIOUS')
    return conciseResultReasons(
      security.suspiciousObservations?.length
        ? security.suspiciousObservations
        : security.features
            .filter((feature) => feature.status === 'REQUIRES_CHECK')
            .map((feature) => feature.detail),
    );
  return conciseResultReasons([...(security?.limitations ?? []), security?.message ?? ''], 1);
}
