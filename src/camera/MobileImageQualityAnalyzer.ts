import type { ImageQualityAnalyzer } from './ImageQualityAnalyzer';
import { unknownAcceptableQuality } from './ImageQualityAnalyzer';
export class MobileImageQualityAnalyzer implements ImageQualityAnalyzer {
  async analyze(_imageUri: string) { return unknownAcceptableQuality(); }
}
