import type { OCRResult } from '@/types/recognition';
export interface OCRService { recognize(imageUri: string): Promise<OCRResult>; }
export const emptyOCRResult = (): OCRResult => ({ rawText: '', detectedNumerals: [], denominationCandidate: null, confidenceOrNull: null, unsupported2000Evidence: false });
export function parseCurrencyNumerals(rawText: string, confidenceOrNull: number | null): OCRResult {
  const detectedNumerals: string[] = rawText.match(/(?:2000|500|200|100|50|20|10)/g) ?? [];
  const unsupported2000Evidence = detectedNumerals.includes('2000');
  const supported = detectedNumerals.find((value) => value !== '2000') as OCRResult['denominationCandidate'] | undefined;
  return { rawText, detectedNumerals, denominationCandidate: unsupported2000Evidence ? null : supported ?? null, confidenceOrNull, unsupported2000Evidence };
}
