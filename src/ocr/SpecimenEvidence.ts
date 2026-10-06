import { CONSENSUS_THRESHOLDS as C } from '@/constants/recognition';
export interface SpecimenEvidence {
  reliability: 'STRONG' | 'WEAK' | 'NONE';
  markings: string[];
  readings: { marking: string; confidence: number | null }[];
}
const indicators = [
  'SPECIMEN',
  'SAMPLE',
  'NOT LEGAL TENDER',
  'NOT VALID CURRENCY',
  'PLAY MONEY',
  'PROP MONEY',
  'FOR MOTION PICTURE USE ONLY',
  'REPRODUCTION',
  'COPY',
];
export function specimenMarkings(text: string): string[] {
  const normalized = text
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
  const tokens = normalized.split(/\s+/);
  return indicators.filter((phrase) => {
    const pattern = phrase.split(' ');
    if (tokens.some((_, i) => pattern.every((token, j) => tokens[i + j] === token))) return true;
    // Letter-spaced markings need every letter as a complete token, not arbitrary joining.
    const letters = phrase.replace(/ /g, '').split('');
    return tokens.some((_, i) => letters.every((letter, j) => tokens[i + j] === letter));
  });
}
export function extractSpecimenEvidence(output: {
  text: string;
  elements: { text: string; confidence: number | null }[];
}): SpecimenEvidence {
  const markings = specimenMarkings(output.text);
  const readings = output.elements.flatMap((element) =>
    specimenMarkings(element.text)
      .filter((marking) => markings.includes(marking))
      .map((marking) => ({ marking, confidence: element.confidence })),
  );
  // Phrases split across native elements: use the weakest element for that phrase.
  const tokens = output.elements.flatMap((element, elementIndex) =>
    element.text
      .normalize('NFKC')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .map((text) => ({ text, confidence: element.confidence, elementIndex })),
  );
  const groupedReadings = new Set<string>();
  for (const marking of markings) {
    for (const pattern of [marking.split(' '), marking.replace(/ /g, '').split('')]) {
      if (pattern.length < 2) continue;
      for (let i = 0; i <= tokens.length - pattern.length; i++) {
        if (!pattern.every((token, j) => tokens[i + j]?.text === token)) continue;
        const span = tokens.slice(i, i + pattern.length);
        const elements = [...new Set(span.map((t) => t.elementIndex))];
        const key = marking + ':' + elements.join(',');
        if (elements.length < 2 || groupedReadings.has(key)) continue;
        groupedReadings.add(key);
        const confidence = span.map((t) => t.confidence);
        readings.push({
          marking,
          confidence: confidence.every((c) => c !== null && Number.isFinite(c) && c >= 0 && c <= 1)
            ? Math.min(...(confidence as number[]))
            : null,
        });
      }
    }
  }
  return {
    markings,
    readings,
    reliability: reliableSpecimenReadings(markings, readings)
      ? 'STRONG'
      : markings.length
        ? 'WEAK'
        : 'NONE',
  };
}
export function reliableSpecimenReadings(
  markings: string[],
  readings: SpecimenEvidence['readings'],
): boolean {
  return markings.some((marking) => {
    const scores = readings
      .filter(
        (r) =>
          r.marking === marking &&
          r.confidence !== null &&
          Number.isFinite(r.confidence) &&
          r.confidence >= 0 &&
          r.confidence <= 1,
      )
      .map((r) => r.confidence as number)
      .sort((a, b) => b - a);
    return (
      (scores[0] ?? 0) >= C.ocrSingleMinimum ||
      (scores.length >= 2 &&
        scores[0]! >= C.ocrRepeatedPrimary &&
        scores[1]! >= C.ocrRepeatedCorroboration)
    );
  });
}
export function reliableSpecimenOCR(
  ocr: { rawText: string; specimenEvidence?: SpecimenEvidence } | null | undefined,
): boolean {
  const evidence = ocr?.specimenEvidence;
  if (!evidence || evidence.reliability !== 'STRONG') return false;
  const visible = specimenMarkings(ocr!.rawText);
  return reliableSpecimenReadings(
    evidence.markings.filter((m) => visible.includes(m)),
    evidence.readings,
  );
}
