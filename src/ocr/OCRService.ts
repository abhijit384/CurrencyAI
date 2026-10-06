import type { OCRResult, SupportedDenomination } from '@/types/recognition';
import { extractSpecimenEvidence } from './SpecimenEvidence';
import { CONSENSUS_THRESHOLDS as C } from '@/constants/recognition';

export interface OCRService {
  recognize(imageUri: string): Promise<OCRResult>;
}

export const emptyOCRResult = (): OCRResult => ({
  rawText: '',
  detectedNumerals: [],
  denominationCandidate: null,
  confidenceOrNull: null,
  unsupported2000Evidence: false,
});

export interface DenominationMatch {
  raw: string;
  normalized: SupportedDenomination | '2000';
  type: 'NUMERAL' | 'WORD' | 'SYMBOL_NUMERAL';
}

const DENOMINATION_WORDS: { regex: RegExp; denomination: SupportedDenomination | '2000' }[] = [
  { regex: /\b(?:two\s+thousand\s+rupees|दो\s+ह[ज़ज]ार\s+रुपये)\b/i, denomination: '2000' },
  { regex: /\b(?:five\s+hundred\s+rupees|पा[ँं]च\s+सौ\s+रुपये)\b/i, denomination: '500' },
  { regex: /\b(?:two\s+hundred\s+rupees|दो\s+सौ\s+रुपये)\b/i, denomination: '200' },
  {
    regex:
      /\b(?<!(?:five|two|पा[ँं]च|दो)\s+)(?:(?:one\s+)?hunde?re?d?\s+(?:r|p)upees?|(?:one\s+)?hunere\s+pupees|एक\s+सौ\s+रुपये)\b/i,
    denomination: '100',
  },
  { regex: /\b(?:fifty\s+rupees|पचास\s+रुपये)\b/i, denomination: '50' },
  { regex: /\btwenty(?:\s*rupees)?\b|(?<!\p{L})बीस(?:\s+रुपये)?(?!\p{L})/iu, denomination: '20' },
  { regex: /\b(?:ten\s+rupees|दस\s+रुपये)\b/i, denomination: '10' },
];

export function isExcludedText(text: string): boolean {
  if (/\b(serial|year|date|image\s*id|copyright)\b|©|\d[.,]\d|\d\s*%/i.test(text)) return true;
  // Serial number pattern: e.g. 3GN 836526 or 3GN 100 (exclude unless currency prefix like Z 100 or Rs 100)
  if (
    !/₹|\b(?:rs\.?|rupees|re\.?|inr|[zZ])\b/i.test(text) &&
    /\b(?:\d[A-Z]{1,3}|[A-Z]{1,3}\d?)\s+\d{2,}\b/i.test(text)
  ) {
    return true;
  }
  // Standalone 5 or 6 digit number like 836526, 41276, 43276
  if (/^\s*\d{5,8}\s*$/.test(text)) return true;
  return false;
}

export function extractDenominationTokens(
  text: string,
  currencyContext = false,
): DenominationMatch[] {
  // R is an ambiguous OCR rendering of ₹; accept only with explicit currency context, never a serial prefix.
  if (/\b(?:rupees|reserve bank|inr)\b|रुपये/i.test(text)) {
    text = text.replace(/\bR\s*(20)(?![0-9A-Z])/g, '₹$1');
  }
  if (currencyContext && /^\s*R\s*20\s*$/.test(text)) text = '₹20';
  if (isExcludedText(text)) return [];

  const results: DenominationMatch[] = [];

  // Transliterate Devanagari and Bengali digits
  const normalized = text.replace(/[०-९০-৯]/g, (char) =>
    String(char.charCodeAt(0) - (char >= '০' ? 0x09e6 : 0x0966)),
  );

  // 1. Check denomination words
  for (const { regex, denomination } of DENOMINATION_WORDS) {
    const match = normalized.match(regex);
    if (match) {
      results.push({ raw: match[0], normalized: denomination, type: 'WORD' });
    }
  }

  // 2. Check prefixed currency symbols: ₹, Rs, RS, Re, INR, and Z/z (common OCR misread of ₹)
  // e.g. ₹100, ₹ 100, Rs100, Rs 100, RS100, RS 100, Z100, Z 100, z100, z 100
  const prefixRegex =
    /(?:₹|(?<=\s|^|[^0-9a-zA-Z])(?:rs\.?|re\.?|inr|[zZ]))\s*(2000|500|200|100|50|20|10)(?![0-9a-zA-Z%])/gi;
  let match: RegExpExecArray | null;
  while ((match = prefixRegex.exec(normalized)) !== null) {
    const denom = match[1] as SupportedDenomination | '2000';
    results.push({ raw: match[0].trim(), normalized: denom, type: 'SYMBOL_NUMERAL' });
  }

  // 3. Check standalone numerals bounded by non-alphanumeric characters
  const numeralRegex = /(?<![0-9a-zA-Z%])(2000|500|200|100|50|20|10)(?![0-9a-zA-Z%])/g;
  while ((match = numeralRegex.exec(normalized)) !== null) {
    const denom = match[1] as SupportedDenomination | '2000';
    const alreadyCaptured = results.some(
      (r) => r.type === 'SYMBOL_NUMERAL' && r.normalized === denom && r.raw.includes(match![0]),
    );
    if (!alreadyCaptured) {
      results.push({ raw: match[0], normalized: denom, type: 'NUMERAL' });
    }
  }

  return results;
}

export function parseCurrencyNumerals(rawText: string, confidenceOrNull: number | null): OCRResult {
  const lines = rawText.split(/\r?\n/);
  const allTokens: DenominationMatch[] = [];

  for (const line of lines) {
    const lineTokens = extractDenominationTokens(line);
    allTokens.push(...lineTokens);
  }

  const detectedNumerals = [...new Set(allTokens.map((t) => t.normalized))];
  const unsupported2000Evidence = detectedNumerals.includes('2000');
  const supported = detectedNumerals.find((value) => value !== '2000') as
    OCRResult['denominationCandidate'] | undefined;

  return {
    rawText,
    detectedNumerals,
    denominationCandidate: unsupported2000Evidence ? null : (supported ?? null),
    confidenceOrNull,
    unsupported2000Evidence,
    denominationEvidence: {
      detectedDenominations: detectedNumerals.map(Number),
      primaryDenomination: supported && !unsupported2000Evidence ? Number(supported) : null,
      reliability:
        detectedNumerals.length > 1
          ? 'CONFLICTING'
          : detectedNumerals.length === 1
            ? 'WEAK'
            : 'NONE',
      confidence: confidenceOrNull,
      evidence: allTokens.map((t) => ({
        raw: t.raw,
        normalized: t.normalized,
        type: t.type,
        confidence: confidenceOrNull,
      })),
      reliableDenominations: [],
      rawRelevantText: lines.filter((l) => extractDenominationTokens(l).length > 0),
      reasonCodes: allTokens.length ? ['PARSED_CURRENCY_NUMERALS'] : ['NO_NUMERALS_FOUND'],
    },
  };
}

export function nativeOCREvidence(output: {
  text: string;
  elements: { text: string; confidence: number | null }[];
}): OCRResult {
  const tokensOf = (text: string) =>
    extractDenominationTokens(text, /RESERVE BANK OF INDIA|\bRUPEES\b|रुपये/i.test(output.text));
  const lines = output.text.split(/\r?\n/);
  const relevantLines = lines.filter((line) => !isExcludedText(line));
  const elements = output.elements.filter((element) => {
    if (isExcludedText(element.text)) return false;
    const containing = lines.filter((line) => line.includes(element.text));
    return !containing.length || containing.some((line) => !isExcludedText(line));
  });

  const confidenceOf = (value: number | null) =>
    value !== null && Number.isFinite(value) && value >= 0 && value <= 1 ? value : 0;

  const allTokens: (DenominationMatch & { confidence: number })[] = [];

  for (const line of relevantLines) {
    const tokens = tokensOf(line);
    for (const t of tokens) {
      allTokens.push({ ...t, confidence: 0 });
    }
  }

  for (const element of elements) {
    const tokens = tokensOf(element.text);
    const conf = confidenceOf(element.confidence);
    for (const t of tokens) {
      allTokens.push({ ...t, confidence: conf });
    }
  }

  const detected = [...new Set(allTokens.map((t) => t.normalized))];

  const fullTextUpper = output.text.toUpperCase();
  const bankContext =
    fullTextUpper.includes('RESERVE BANK OF INDIA') ||
    ['RESERVE', 'BANK', 'INDIA'].every((word) =>
      elements.some(
        (e) =>
          e.text.toUpperCase().includes(word) && confidenceOf(e.confidence) >= C.ocrContextMinimum,
      ),
    );

  const reliable = detected.filter((value) => {
    const readings = elements
      .filter((e) => {
        const eTokens = tokensOf(e.text);
        return eTokens.some((t) => t.normalized === value);
      })
      .map((e) => confidenceOf(e.confidence))
      .sort((a, b) => b - a);

    const hasCurrencyContext =
      relevantLines.some((line) => {
        const lineTokens = tokensOf(line);
        return (
          lineTokens.some((t) => t.normalized === value) &&
          (/₹|\b(?:rs\.?|rupees|re\.?|inr|z)\b/i.test(line) ||
            /रुपये|रुपी/i.test(line) ||
            lineTokens.some((t) => t.type === 'WORD' || t.type === 'SYMBOL_NUMERAL'))
        );
      }) ||
      elements.some((e) => {
        const eTokens = tokensOf(e.text);
        return eTokens.some(
          (t) => t.normalized === value && (t.type === 'WORD' || t.type === 'SYMBOL_NUMERAL'),
        );
      });

    // Categorical evidence strength
    return (
      ((readings[0] ?? 0) >= C.ocrSingleMinimum && (hasCurrencyContext || value === '2000')) ||
      (bankContext &&
        readings.length >= 2 &&
        (readings[0] ?? 0) >= C.ocrRepeatedPrimary &&
        (readings[1] ?? 0) >= C.ocrRepeatedCorroboration)
    );
  });

  const primary = detected.length === 1 ? detected[0] : null;
  const strong = reliable.length === 1 && detected.length === 1;
  const selected = reliable.includes('2000') ? '2000' : primary;
  const actualConfidence = selected
    ? Math.max(
        0,
        ...elements
          .filter((e) => tokensOf(e.text).some((t) => t.normalized === selected))
          .map((e) => confidenceOf(e.confidence)),
      )
    : null;

  const unsupported2000Evidence =
    reliable.includes('2000') ||
    allTokens.some((t) => t.normalized === '2000' && t.type === 'WORD');

  const evidenceItems = allTokens.map((t) => ({
    raw: t.raw,
    normalized: t.normalized,
    type: t.type,
    confidence: t.confidence > 0 ? t.confidence : null,
  }));

  return {
    rawText: output.text,
    specimenEvidence: extractSpecimenEvidence(output),
    detectedNumerals: detected,
    denominationCandidate:
      primary && primary !== '2000' ? (primary as OCRResult['denominationCandidate']) : null,
    confidenceOrNull: actualConfidence,
    unsupported2000Evidence,
    denominationEvidence: {
      detectedDenominations: detected.map(Number),
      primaryDenomination: primary ? Number(primary) : null,
      reliability:
        reliable.length > 1 ? 'CONFLICTING' : strong ? 'STRONG' : detected.length ? 'WEAK' : 'NONE',
      confidence: actualConfidence,
      evidence: evidenceItems,
      reliableDenominations: reliable.map(Number),
      rawRelevantText: relevantLines.filter((line) => tokensOf(line).length > 0),
      reasonCodes: strong
        ? ['CONTEXTUAL_NATIVE_OCR']
        : reliable.length > 1
          ? ['CONFLICTING_OCR_DENOMINATIONS']
          : ['OCR_NOT_STRONG'],
    },
  };
}

export function hasStrongOCR(ocr: OCRResult | null): boolean {
  if (!ocr?.denominationCandidate || ocr.unsupported2000Evidence) return false;
  const structured = ocr.denominationEvidence;
  if (structured) {
    return (
      structured.reliability === 'STRONG' &&
      structured.primaryDenomination === Number(ocr.denominationCandidate) &&
      structured.detectedDenominations.length === 1 &&
      structured.detectedDenominations[0] === structured.primaryDenomination &&
      structured.reliableDenominations.length === 1 &&
      structured.reliableDenominations[0] === structured.primaryDenomination
    );
  }
  return (
    (ocr.confidenceOrNull ?? 0) >= C.ocrSingleMinimum &&
    ocr.detectedNumerals.includes(ocr.denominationCandidate) &&
    ocr.detectedNumerals.every((value) => value === ocr.denominationCandidate)
  );
}
