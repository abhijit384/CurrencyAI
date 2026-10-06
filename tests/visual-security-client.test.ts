import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteEvidence } from '@/security/SecurityTypes';
import { MODEL_CLASSES } from '@/types/recognition';
import { unknownAcceptableQuality } from '@/camera/ImageQualityAnalyzer';

const mocks = vi.hoisted(() => ({
  images: new Map<string, { width: number; height: number }>(),
  resized: [] as { width?: number; height?: number }[],
  saved: [] as { compress: number; format: string; base64: boolean }[],
  now: 0,
  image: '/9j/' + 'A'.repeat(200),
}));
vi.mock('expo-file-system/legacy', () => ({
  getInfoAsync: vi.fn(async (uri: string) => {
    mocks.now += 10;
    return { exists: mocks.images.has(uri), isDirectory: false, size: 4096 };
  }),
}));
vi.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: vi.fn((uri: string) => {
      const original = mocks.images.get(uri)!;
      let width = original.width;
      let height = original.height;
      mocks.now += 5;
      return {
        resize: vi.fn((size: { width?: number; height?: number }) => {
          mocks.resized.push(size);
          if (size.width) {
            width = size.width;
            height = Math.round((original.height * width) / original.width);
          }
          if (size.height) {
            height = size.height;
            width = Math.round((original.width * height) / original.height);
          }
        }),
        renderAsync: vi.fn(async () => {
          mocks.now += 30;
          return {
            width,
            height,
            saveAsync: vi.fn(
              async (options: { compress: number; format: string; base64: boolean }) => {
                mocks.now += 20;
                mocks.saved.push(options);
                return { uri: uri + '.analysis-' + mocks.saved.length, base64: mocks.image };
              },
            ),
          };
        }),
      };
    }),
  },
}));
vi.mock('@/storage/tokenStorage', () => ({
  tokenStorage: { get: vi.fn(async () => 'PRIVATE_TOKEN') },
}));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { apiBaseUrl: 'http://localhost:5000' } } },
}));

import { encodeNoteCrop, SECURITY_ANALYSIS_IMAGE } from '@/security/EncodeNoteCrop';
import { requestVisualSecurity } from '@/security/VisualSecurityClient';
import { ScanLifecycle } from '@/scan/ScanLifecycle';
import { compareSecurityAnalysisCopies } from '@/security/CompareSecurityImages';

function note(width = 2464, height = 1146): NoteEvidence {
  const uri = 'file:///selected-roi-' + width + '-' + height + '.jpg';
  mocks.images.set(uri, { width, height });
  return {
    uri,
    width,
    height,
    quality: unknownAcceptableQuality(),
    ocr: null,
    roiSource: 'AUTO_RECTIFIED_NOTE',
    prediction: {
      className: '500',
      classIndex: 5,
      confidence: 0.95,
      scores: MODEL_CLASSES.map((_, i) => (i === 5 ? 0.95 : 0.05 / 7)),
      modelVersion: 'fixture',
    },
  };
}
const evidence = (assessment = 'VISUALLY_CONSISTENT') => ({
  denomination: 500,
  imageQuality: 'GOOD',
  securityAssessment: assessment,
  confidence: 'HIGH',
  observations: [
    {
      feature: 'layout',
      status: 'PRESENT',
      reason: 'Portrait and numerals have expected placement.',
    },
  ],
  suspiciousObservations: [],
  warnings: ['UV and tactile printing cannot be checked from this photograph.'],
});
const timing = { geminiMs: 150, parseMs: 5, totalMs: 200, requestCount: 1, retryCount: 0 };
beforeEach(() => {
  mocks.images.clear();
  mocks.resized.length = 0;
  mocks.saved.length = 0;
  mocks.now = 0;
  vi.stubGlobal('__DEV__', true);
  vi.spyOn(Date, 'now').mockImplementation(() => mocks.now);
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('security analysis image copies and timing diagnostics', () => {
  it('offers an opt-in native 2000/1280/1600 comparison without any Gemini requests', async () => {
    const original = note();
    const tx = new ScanLifecycle().beginScan();
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const results = await compareSecurityAnalysisCopies(original, tx);
    expect(results.map(({ width, height }) => [width, height])).toEqual([
      [2000, 930],
      [1280, 595],
      [1600, 744],
    ]);
    expect(
      results.every(
        (result) =>
          result.imageBytes > 0 && result.imageEncodeMs >= 0 && result.jpegQuality === 0.9,
      ),
    ).toBe(true);
    expect(tx.resources.size).toBe(3);
    expect(tx.resources.has(original.uri)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain(mocks.image);
  });
  it.each([
    [2464, 1146, 1280, 595],
    [1034, 2550, 519, 1280],
    [1000, 450, 1000, 450],
  ])(
    'preserves %i × %i aspect ratio as %i × %i without overwriting the ROI',
    async (width, height, expectedWidth, expectedHeight) => {
      const original = note(width, height);
      const before = { ...original };
      const tx = new ScanLifecycle().beginScan();
      const encoded = await encodeNoteCrop(original, undefined, tx, SECURITY_ANALYSIS_IMAGE);
      expect(encoded).toMatchObject({
        width: expectedWidth,
        height: expectedHeight,
        mimeType: 'image/jpeg',
      });
      expect(mocks.saved[0]).toMatchObject({ compress: 0.9, format: 'jpeg', base64: true });
      expect(original).toEqual(before);
      expect(tx.resources.has(original.uri)).toBe(false);
      expect(tx.resources.has(original.uri + '.analysis-1')).toBe(true);
      expect(expectedWidth).not.toBe(expectedHeight);
      if (width <= 1280 && height <= 1280) expect(mocks.resized).toHaveLength(0);
      else expect(Object.keys(mocks.resized[0]!)).toHaveLength(1);
    },
  );
  it('keeps denomination-recovery encoding at its existing 2000 px / 0.9 profile', async () => {
    const result = await encodeNoteCrop(note());
    expect(result).toMatchObject({ width: 2000, height: 930 });
    expect(mocks.saved[0]?.compress).toBe(0.9);
  });
  it.each(['VISUALLY_CONSISTENT', 'SUSPICIOUS', 'UNABLE_TO_VERIFY'])(
    'submits %s exactly once with correlated input and genuine timing fields',
    async (assessment) => {
      const fetcher = vi.fn(async (_url: string, _init: RequestInit) => {
        mocks.now += 300;
        return new Response(
          JSON.stringify({
            evidence: evidence(assessment),
            securityTiming: { ...timing, apiKey: 'DO_NOT_LOG' },
          }),
        );
      });
      vi.stubGlobal('fetch', fetcher);
      const original = note();
      const tx = new ScanLifecycle().beginScan();
      expect(await requestVisualSecurity(original, null, undefined, undefined, tx)).toMatchObject({
        securityAssessment: assessment,
      });
      expect(fetcher).toHaveBeenCalledOnce();
      const [url, init] = fetcher.mock.calls[0]!;
      expect(url).toContain('/analysis/security');
      const body = JSON.parse(init.body as string);
      expect(body.front).toMatchObject({ width: 1280, height: 595, mimeType: 'image/jpeg' });
      expect(body.denomination).toBe('500');
      expect(new Headers(init.headers).get('X-Scan-Id')).toBe(tx.scanId);
      expect(console.info).toHaveBeenCalledWith(
        '[CurrencyAI Security Input]',
        expect.objectContaining({
          scanId: tx.scanId,
          denomination: '500',
          sourceWidth: 2464,
          sourceHeight: 1146,
          analysisWidth: 1280,
          analysisHeight: 595,
          imageBase64Length: mocks.image.length,
          roiSource: 'AUTO_RECTIFIED_NOTE',
        }),
      );
      expect(console.info).toHaveBeenCalledWith('[CurrencyAI Security Timing]', {
        scanId: tx.scanId,
        roiPreparationMs: 10,
        imageEncodeMs: 55,
        networkMs: 100,
        geminiMs: 150,
        parseMs: 5,
        totalSecurityMs: 365,
        requestCount: 1,
        retryCount: 0,
        apiRoundTripMs: 300,
      });
      const logs = JSON.stringify(vi.mocked(console.info).mock.calls);
      expect(logs).not.toContain(mocks.image);
      expect(logs).not.toContain('PRIVATE_TOKEN');
      expect(logs).not.toContain('DO_NOT_LOG');
      expect(original.width).toBe(2464);
    },
  );
  it('logs quota timing from the backend error without retrying or hiding the category', async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ code: 'GEMINI_QUOTA_EXHAUSTED', securityTiming: timing }), {
          status: 503,
        }),
    );
    vi.stubGlobal('fetch', fetcher);
    const tx = new ScanLifecycle().beginScan();
    await expect(
      requestVisualSecurity(note(), null, undefined, undefined, tx),
    ).rejects.toMatchObject({ serverCode: 'GEMINI_QUOTA_EXHAUSTED' });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(console.info).toHaveBeenCalledWith(
      '[CurrencyAI Security Timing]',
      expect.objectContaining({ scanId: tx.scanId, requestCount: 1, retryCount: 0, geminiMs: 150 }),
    );
  });
  it('does not invent Gemini counts/timings when the backend is unreachable', async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError('Offline');
    });
    vi.stubGlobal('fetch', fetcher);
    await expect(requestVisualSecurity(note(), null)).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
    expect(console.info).toHaveBeenCalledWith(
      '[CurrencyAI Security Timing]',
      expect.objectContaining({
        requestCount: null,
        retryCount: null,
        geminiMs: null,
        networkMs: null,
      }),
    );
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('emits zero Gemini requests when the selected ROI is unavailable', async () => {
    const original = note();
    mocks.images.clear();
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    await expect(requestVisualSecurity(original, null)).rejects.toThrow('SCAN_RESOURCE_MISSING');
    expect(fetcher).not.toHaveBeenCalled();
    expect(console.info).toHaveBeenCalledWith(
      '[CurrencyAI Security Timing]',
      expect.objectContaining({ requestCount: 0, retryCount: 0, imageEncodeMs: 0 }),
    );
  });
  it('keeps security input and timings out of production logs', async () => {
    vi.stubGlobal('__DEV__', false);
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () => new Response(JSON.stringify({ evidence: evidence(), securityTiming: timing })),
      ),
    );
    await requestVisualSecurity(note(), null);
    expect(console.info).not.toHaveBeenCalledWith('[CurrencyAI Security Input]', expect.anything());
    expect(console.info).not.toHaveBeenCalledWith(
      '[CurrencyAI Security Timing]',
      expect.anything(),
    );
  });
});
