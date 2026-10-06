import { describe, expect, it } from 'vitest';
import {
  banknoteGuide,
  mapGuideToImage,
  mapExpandedGuideToImage,
  SCAN_GUIDANCE,
  type CaptureGeometry,
} from '@/camera/GuideGeometry';
import { analyzeCropQuality } from '@/camera/CropQuality';
import { parseCurrencyNumerals, nativeOCREvidence } from '@/ocr/OCRService';
import { qualityGuidance } from '@/camera/QualityGuidance';
const geometry = (fit: CaptureGeometry['fit'] = 'cover'): CaptureGeometry => ({
  preview: { width: 400, height: 800 },
  guide: { x: 20, y: 300, width: 360, height: 180 },
  fit,
  mirrored: false,
});
describe('guide mapping', () => {
  it('inverts portrait aspect fill of a landscape photo including side cropping', () => {
    expect(mapGuideToImage(geometry(), { width: 4000, height: 3000 }).rect).toEqual({
      x: 1325,
      y: 1125,
      width: 1350,
      height: 675,
    });
  });
  it('inverts native fit-center letterboxing', () => {
    expect(mapGuideToImage(geometry('contain'), { width: 4000, height: 3000 }).rect).toEqual({
      x: 200,
      y: 500,
      width: 3600,
      height: 1800,
    });
  });
  it('normalizes RAW 90 degree EXIF coordinates', () => {
    const g = {
      ...geometry(),
      preview: { width: 300, height: 400 },
      guide: { x: 0, y: 0, width: 150, height: 200 },
    };
    expect(mapGuideToImage(g, { width: 4000, height: 3000 }, 90).rect).toEqual({
      x: 0,
      y: 1500,
      width: 2000,
      height: 1500,
    });
  });
  it('handles 180 and 270 degree display rotations', () => {
    const g = {
      ...geometry(),
      preview: { width: 400, height: 300 },
      guide: { x: 0, y: 0, width: 200, height: 150 },
    };
    expect(mapGuideToImage(g, { width: 4000, height: 3000 }, 180).rect).toEqual({
      x: 2000,
      y: 1500,
      width: 2000,
      height: 1500,
    });
    expect(
      mapGuideToImage(
        { ...g, preview: { width: 300, height: 400 } },
        { width: 4000, height: 3000 },
        270,
      ).rect.x,
    ).toBe(2500);
  });
  it('unmirrors a front preview', () => {
    const g = {
      preview: { width: 400, height: 300 },
      guide: { x: 10, y: 20, width: 100, height: 50 },
      fit: 'cover' as const,
      mirrored: true,
    };
    expect(mapGuideToImage(g, { width: 4000, height: 3000 }).rect).toEqual({
      x: 2900,
      y: 200,
      width: 1000,
      height: 500,
    });
  });
  it('clips safely and reports clipping', () => {
    expect(
      mapGuideToImage(
        { ...geometry(), guide: { x: -300, y: 300, width: 360, height: 180 } },
        { width: 400, height: 800 },
      ).clipped,
    ).toBe(true);
  });
  it('rejects missing, NaN and wholly outside geometry', () => {
    expect(() => banknoteGuide({ width: 0, height: 800 })).toThrow();
    expect(() =>
      mapGuideToImage(
        { ...geometry(), guide: { x: NaN, y: 0, width: 2, height: 2 } },
        { width: 400, height: 800 },
      ),
    ).toThrow();
    expect(() =>
      mapGuideToImage(
        { ...geometry(), guide: { x: 1000, y: 0, width: 2, height: 2 } },
        { width: 400, height: 800 },
      ),
    ).toThrow();
  });
  it('uses a large landscape guide in both orientations', () => {
    for (const size of [
      { width: 400, height: 800 },
      { width: 800, height: 400 },
    ]) {
      const guide = banknoteGuide(size);
      expect(guide.width / guide.height).toBeCloseTo(2.15);
      expect(guide.x).toBeGreaterThanOrEqual(0);
      expect(guide.y).toBeGreaterThanOrEqual(0);
    }
  });
  it('mapExpandedGuideToImage expands proportionally and clamps to image bounds', () => {
    const raw = { width: 4000, height: 3000 };
    const base = mapGuideToImage(geometry(), raw);
    const expanded = mapExpandedGuideToImage(geometry(), raw, 0.25, 0.3);
    expect(expanded.rect.width).toBeGreaterThan(base.rect.width);
    expect(expanded.rect.height).toBeGreaterThan(base.rect.height);
    expect(expanded.rect.x).toBeLessThanOrEqual(base.rect.x);
    expect(expanded.rect.y).toBeLessThanOrEqual(base.rect.y);
    expect(expanded.clipped).toBe(false);
  });
});
describe('conservative quality and accessibility', () => {
  it('rejects severe darkness and overexposure', () => {
    expect(
      analyzeCropQuality(new Float32Array(300).fill(0), 1000, 500, false).reasonCodes,
    ).toContain('MORE_LIGHT_NEEDED');
    expect(
      analyzeCropQuality(new Float32Array(300).fill(255), 1000, 500, false).reasonCodes,
    ).toContain('SEVERE_OVEREXPOSURE');
  });
  it('rejects clipped / undersized extraction without inventing note coverage', () => {
    const pixels = Float32Array.from({ length: 300 }, (_, i) => i % 255);
    const result = analyzeCropQuality(pixels, 200, 100, true);
    expect(result.reasonCodes).toEqual(['CROP_TOO_SMALL', 'GUIDE_CLIPPED']);
    expect(result.noteCoverage).toBeNull();
    expect(result.perspectiveAcceptable).toBeNull();
  });
  it('keeps required accessible guidance', () => {
    expect(SCAN_GUIDANCE.frame).toBe('Hold one note in front of the rear camera.');
    expect(Object.values(SCAN_GUIDANCE)).toContain('Capture complete.');
    expect(Object.values(SCAN_GUIDANCE)).toContain('Hold steady.');
  });
});
describe('OCR whole-token safety', () => {
  it('requires actual native confidence for a 2000 veto', () => {
    for (const confidence of [null, 0.89, NaN, 2])
      expect(
        nativeOCREvidence({ text: '2000', elements: [{ text: '2000', confidence }] })
          .unsupported2000Evidence,
      ).toBe(false);
    expect(
      nativeOCREvidence({ text: '2000', elements: [{ text: '2000', confidence: 0.95 }] })
        .unsupported2000Evidence,
    ).toBe(true);
    expect(
      nativeOCREvidence({ text: 'AB120005', elements: [{ text: 'AB120005', confidence: 0.99 }] })
        .unsupported2000Evidence,
    ).toBe(false);
  });
  it('retains actual ordinary OCR confidence without calling context-free text strong', () =>
    expect(
      nativeOCREvidence({ text: '500', elements: [{ text: '500', confidence: 0.99 }] })
        .denominationEvidence?.reliability,
    ).toBe('WEAK'));
  it('speaks meaningful quality remediation', () => {
    expect(qualityGuidance(['MORE_LIGHT_NEEDED'])).toContain('More light');
    expect(qualityGuidance(['GUIDE_CLIPPED'])).toContain('Move the note slightly farther away');
  });
  it('recognizes all denominations and local digits', () => {
    expect(parseCurrencyNumerals('10 20 50 100 200 500 2000', 0.95).detectedNumerals).toHaveLength(
      7,
    );
    expect(parseCurrencyNumerals('२००० ২০০০', 0.95).unsupported2000Evidence).toBe(true);
  });
  it('does not extract denomination substrings from serials', () =>
    expect(parseCurrencyNumerals('AB120005 120000 5009', null).detectedNumerals).toEqual([]));
});
