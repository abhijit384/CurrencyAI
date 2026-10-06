import type { ImageQualityResult } from '@/types/recognition';
/** Conservative pixel gate, NOT a banknote detector. Blur, coverage and corners remain unknown. */
export function analyzeCropQuality(
  rgb: Float32Array,
  width: number,
  height: number,
  clipped: boolean,
): ImageQualityResult {
  if (!rgb.length || rgb.length % 3) throw new Error('INVALID_QUALITY_PIXELS');
  let sum = 0,
    squares = 0,
    black = 0,
    white = 0;
  for (let i = 0; i < rgb.length; i += 3) {
    const luma = 0.2126 * rgb[i]! + 0.7152 * rgb[i + 1]! + 0.0722 * rgb[i + 2]!;
    sum += luma;
    squares += luma * luma;
    if (luma < 12) black++;
    if (luma > 248) white++;
  }
  const count = rgb.length / 3,
    mean = sum / count;
  const deviation = Math.sqrt(Math.max(0, squares / count - mean * mean));
  const reasonCodes: string[] = [];
  if (mean < 18 && black / count > 0.8) reasonCodes.push('MORE_LIGHT_NEEDED');
  if (mean > 245 && white / count > 0.85) reasonCodes.push('SEVERE_OVEREXPOSURE');
  if (deviation < 2) reasonCodes.push('NO_VISIBLE_DETAIL');
  if (Math.min(width, height) < 224) reasonCodes.push('CROP_TOO_SMALL');
  if (clipped) reasonCodes.push('GUIDE_CLIPPED');
  return {
    acceptable: !reasonCodes.length,
    blurScore: null,
    brightness: mean < 18 ? 'dark' : mean > 245 ? 'bright' : 'good',
    contrast: deviation < 2 ? 'low' : 'good',
    glareDetected: false,
    noteCoverage: null,
    perspectiveAcceptable: null,
    multipleNotesLikely: false,
    reasonCodes,
  };
}
