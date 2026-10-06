import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { CaptureGeometry } from '@/camera/GuideGeometry';

(globalThis as any).__DEV__ = true;

// Use vi.hoisted for variables referenced inside vi.mock factories
const { manipulatedSources, releasedImageRefs, mockState } = vi.hoisted(() => ({
  manipulatedSources: [] as string[],
  releasedImageRefs: new Set<object>(),
  mockState: {
    failAutoCrop: false,
  },
}));

// Mock Skia
vi.mock('@shopify/react-native-skia', () => ({
  Skia: {
    Data: {
      fromBase64: vi.fn(() => ({})),
    },
    Image: {
      MakeImageFromEncoded: vi.fn(() => ({
        width: () => 224,
        height: () => 224,
        readPixels: () => new Uint8Array(224 * 224 * 4),
        dispose: vi.fn(),
      })),
    },
  },
  ColorType: { RGBA_8888: 4 },
  AlphaType: { Opaque: 1 },
}));

// Mock FileSystem
vi.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  getInfoAsync: vi.fn().mockResolvedValue({ exists: true }),
  makeDirectoryAsync: vi.fn().mockResolvedValue(undefined),
  copyAsync: vi.fn().mockResolvedValue(undefined),
}));

// Mock ImageManipulator with strict native SharedObject lifecycle enforcement
vi.mock('expo-image-manipulator', () => ({
  ImageManipulator: {
    manipulate: vi.fn((sourceUri: string) => {
      manipulatedSources.push(sourceUri);
      let cropRect: any = null;
      let resizeDims: any = null;

      return {
        crop: vi.fn((rect) => {
          if (mockState.failAutoCrop && rect.width === 880) {
            throw new Error(
              'The 1st argument cannot be cast to type expo.modules.imagemanipulator.ImageRef (received class java.lang.Integer) Caused by: Cannot use shared object that was already released',
            );
          }
          cropRect = rect;
        }),
        resize: vi.fn((dims) => {
          resizeDims = dims;
        }),
        renderAsync: vi.fn(async () => {
          const nativeHandle = {};
          const imageRef = {
            _nativeHandle: nativeHandle,
            get width() {
              if (releasedImageRefs.has(nativeHandle)) {
                throw new Error(
                  'The 1st argument cannot be cast to type expo.modules.imagemanipulator.ImageRef (received class java.lang.Integer) Caused by: Cannot use shared object that was already released',
                );
              }
              return resizeDims ? resizeDims.width : cropRect ? cropRect.width : 1080;
            },
            get height() {
              if (releasedImageRefs.has(nativeHandle)) {
                throw new Error(
                  'The 1st argument cannot be cast to type expo.modules.imagemanipulator.ImageRef (received class java.lang.Integer) Caused by: Cannot use shared object that was already released',
                );
              }
              return resizeDims ? resizeDims.height : cropRect ? cropRect.height : 1920;
            },
            saveAsync: vi.fn(async ({ base64 }: { base64?: boolean } = {}) => {
              if (releasedImageRefs.has(nativeHandle)) {
                throw new Error('Cannot use shared object that was already released');
              }
              const isResize = Boolean(resizeDims);
              return {
                uri: isResize
                  ? `file:///cache/preview_${Math.random().toString(36).slice(2)}.png`
                  : `file:///cache/crop_${Math.random().toString(36).slice(2)}.jpg`,
                base64: base64 ? 'dGVzdGJhc2U2NA==' : undefined,
                width: resizeDims ? resizeDims.width : cropRect ? cropRect.width : 1080,
                height: resizeDims ? resizeDims.height : cropRect ? cropRect.height : 1920,
              };
            }),
            release: vi.fn(() => {
              releasedImageRefs.add(nativeHandle);
            }),
          };
          return imageRef;
        }),
      };
    }),
  },
  SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
}));

import { preprocessCurrencyImage } from '@/ml/CurrencyImagePreprocessor';
import { banknoteLocalizationService } from '@/camera/BanknoteLocalizationService';
import { ScanLifecycle } from '@/scan/ScanLifecycle';

describe('CurrencyImagePreprocessor - Native SharedObject Lifecycle & Multi-ROI Contract', () => {
  const dummyGeometry: CaptureGeometry = {
    preview: { width: 1080, height: 1920 },
    guide: { x: 90, y: 560, width: 900, height: 480 },
    fit: 'cover',
    mirrored: false,
  };

  const dummyTrace = {
    step: vi.fn(),
    error: vi.fn(),
  };

  beforeEach(() => {
    manipulatedSources.length = 0;
    releasedImageRefs.clear();
    mockState.failAutoCrop = false;
    vi.clearAllMocks();
  });

  it('keeps ten native-preprocessed scans independent with separately owned durable candidates', async () => {
    const scans = new ScanLifecycle();
    const allUris = new Set<string>();
    vi.spyOn(banknoteLocalizationService, 'localize').mockResolvedValue({
      found: false,
      confidence: 0,
      rect: null,
      reason: 'NOTE_DETECTOR_NO_BOUNDARY',
      aspectRatio: null,
      coverage: null,
      handOcclusionDetected: false,
    });
    for (let index = 0; index < 10; index++) {
      const tx = scans.beginScan();
      const capture = `file:///capture_${index}.jpg`;
      const prepared = await tx.work('preprocess', () =>
        preprocessCurrencyImage(capture, dummyTrace, dummyGeometry, tx),
      );
      for (const candidate of prepared.candidates) {
        expect(candidate.highResolution.uri).not.toBe(capture);
        expect(allUris.has(candidate.highResolution.uri)).toBe(false);
        allUris.add(candidate.highResolution.uri);
        expect(tx.resources.has(candidate.highResolution.uri)).toBe(true);
        expect(tx.resources.has(candidate.previewUri)).toBe(true);
      }
    }
    expect(allUris.size).toBe(20);
  });
  it('Section 14: extracts candidates using durable file URIs and primitive metadata with zero ImageRef leakage', async () => {
    const originalCaptureUri = 'file:///storage/emulated/0/DCIM/camera/capture_1.jpg';

    // Mock banknote localization to find a note
    vi.spyOn(banknoteLocalizationService, 'localize').mockResolvedValueOnce({
      found: true,
      confidence: 0.92,
      rect: { x: 100, y: 580, width: 880, height: 440 },
      reason: 'OK',
      aspectRatio: 2.0,
      coverage: 0.45,
      handOcclusionDetected: false,
    });

    const result = await preprocessCurrencyImage(originalCaptureUri, dummyTrace, dummyGeometry);

    expect(result).toBeDefined();
    expect(result.candidates.length).toBeGreaterThanOrEqual(2);

    // Verify all candidates have durable file URIs and primitive numbers
    for (const candidate of result.candidates) {
      expect(candidate.highResolution.uri).toMatch(/^file:\/\//);
      expect(typeof candidate.highResolution.width).toBe('number');
      expect(typeof candidate.highResolution.height).toBe('number');
      expect(candidate.highResolution.width).toBeGreaterThan(0);
      expect(candidate.highResolution.height).toBeGreaterThan(0);

      // Verify no native handles or ImageRef methods escape
      expect((candidate.highResolution as any)._nativeHandle).toBeUndefined();
      expect((candidate.highResolution as any).saveAsync).toBeUndefined();
      expect((candidate.highResolution as any).release).toBeUndefined();

      expect(candidate.previewUri).toMatch(/^file:\/\//);
      expect(candidate.tensor.shape).toEqual([1, 224, 224, 3]);
      expect(candidate.tensor.dtype).toBe('float32');
    }

    // Verify primary candidate also adheres to durable contract
    expect(result.primaryCandidate.highResolution.uri).toMatch(/^file:\/\//);
    expect(typeof result.primaryCandidate.highResolution.width).toBe('number');
    expect(typeof result.primaryCandidate.highResolution.height).toBe('number');
  });

  it('Section 4 & 5: each candidate uses an independent context derived directly from durable file URIs', async () => {
    const originalCaptureUri = 'file:///storage/emulated/0/DCIM/camera/capture_2.jpg';

    vi.spyOn(banknoteLocalizationService, 'localize').mockResolvedValueOnce({
      found: true,
      confidence: 0.88,
      rect: { x: 120, y: 600, width: 840, height: 420 },
      reason: 'OK',
      aspectRatio: 2.0,
      coverage: 0.42,
      handOcclusionDetected: false,
    });

    await preprocessCurrencyImage(originalCaptureUri, dummyTrace, dummyGeometry);

    // Check all manipulation sources:
    // Size query: originalCaptureUri
    // Candidate 1 (AUTO): originalCaptureUri -> renders & saves highRes1 -> resize manipulates highRes1
    // Candidate 2 (EXPANDED): originalCaptureUri -> renders & saves highRes2 -> resize manipulates highRes2
    // Candidate 3 (GUIDE): originalCaptureUri -> renders & saves highRes3 -> resize manipulates highRes3
    expect(manipulatedSources.filter((s) => s === originalCaptureUri).length).toBe(4);

    // Verify that resize contexts use highResolution file URIs, never ImageRef objects
    const resizeSources = manipulatedSources.filter((s) => s !== originalCaptureUri);
    for (const source of resizeSources) {
      expect(typeof source).toBe('string');
      expect(source).toMatch(/^file:\/\//);
    }
  });

  it('Section 12 & 19: one candidate extraction failure does NOT crash the entire scan', async () => {
    const originalCaptureUri = 'file:///storage/emulated/0/DCIM/camera/capture_fail_auto.jpg';

    // Mock banknote localization to find a note
    vi.spyOn(banknoteLocalizationService, 'localize').mockResolvedValueOnce({
      found: true,
      confidence: 0.95,
      rect: { x: 100, y: 580, width: 880, height: 440 },
      reason: 'OK',
      aspectRatio: 2.0,
      coverage: 0.45,
      handOcclusionDetected: false,
    });

    // Make the first crop manipulation (AUTO_RECTIFIED_NOTE with width 880) throw a native SharedObject error
    mockState.failAutoCrop = true;

    // The scan must NOT throw 'processing-failed'
    const result = await preprocessCurrencyImage(originalCaptureUri, dummyTrace, dummyGeometry);

    expect(result).toBeDefined();
    // AUTO candidate failed, but EXPANDED_GUIDE_ROI and GUIDE_ROI must succeed!
    expect(result.candidates.length).toBeGreaterThanOrEqual(1);
    expect(result.candidates.some((c) => c.source === 'EXPANDED_GUIDE_ROI')).toBe(true);
    expect(result.candidates.some((c) => c.source === 'GUIDE_ROI')).toBe(true);
    expect(result.candidates.some((c) => c.source === 'AUTO_RECTIFIED_NOTE')).toBe(false);

    // Primary candidate successfully falls back
    expect(result.primaryCandidate.source).toBe('EXPANDED_GUIDE_ROI');
    expect(result.primaryCandidate.highResolution.uri).toMatch(/^file:\/\//);
  });
});
