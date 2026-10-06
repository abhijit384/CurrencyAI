import { banknoteLocalizationService } from './BanknoteLocalizationService';

export interface DetectionResult {
  noteCount: number;
  coverage: number;
  stable: boolean;
  boundingBoxes: { x: number; y: number; width: number; height: number }[];
}

export interface CurrencyNoteDetector {
  detect(imageUri: string, dimensions?: { width: number; height: number }): Promise<DetectionResult>;
}

export class DefaultCurrencyNoteDetector implements CurrencyNoteDetector {
  async detect(
    imageUri: string,
    dimensions: { width: number; height: number } = { width: 1920, height: 1080 },
  ): Promise<DetectionResult> {
    const result = await banknoteLocalizationService.localize(imageUri, dimensions);
    if (!result.found || !result.rect) {
      return {
        noteCount: 0,
        coverage: 0,
        stable: false,
        boundingBoxes: [],
      };
    }
    return {
      noteCount: 1,
      coverage: result.coverage ?? 0.3,
      stable: result.confidence >= 0.7,
      boundingBoxes: [result.rect],
    };
  }
}

export const currencyNoteDetector = new DefaultCurrencyNoteDetector();
