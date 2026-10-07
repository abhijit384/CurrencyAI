import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ROICandidate } from '@/ml/CurrencyImagePreprocessor';
import { MODEL_CLASSES, type ModelPrediction } from '@/types/recognition';
import { unknownAcceptableQuality } from '@/camera/ImageQualityAnalyzer';

const mocks = vi.hoisted(() => ({
  predictions: new Map<ArrayBuffer, ModelPrediction>(),
  files: new Set<string>(),
  crops: new Map<string, ROICandidate>(),
  uploads: 0,
  multipleNotes: false,
}));
vi.mock('@/ml/TFLiteCurrencyRecognitionModel', () => ({
  currencyRecognitionModel: {
    isLoaded: true,
    initialize: vi.fn(async () => {}),
    ensureLoaded: vi.fn(async () => ({})),
    predict: vi.fn(async (tensor: { data: ArrayBuffer }) => mocks.predictions.get(tensor.data)),
  },
  ensureCurrencyModelLoaded: vi.fn(async () => ({})),
  preloadCurrencyModel: vi.fn(),
}));
vi.mock('@/camera/MultipleNoteCheck', () => ({ hasMultipleNotes: vi.fn(async () => mocks.multipleNotes) }));
vi.mock('@/ml/CurrencyImagePreprocessor', () => ({
  preprocessCurrencyImage: vi.fn(async (uri: string) => {
    const candidate = mocks.crops.get(uri)!;
    return { ...candidate, primaryCandidate: candidate, candidates: [candidate], mapping: {} };
  }),
}));
vi.mock('@/ocr/OnDeviceOCRService', () => ({
  recognizeNoteText: vi.fn(async () => ({ evidence: null, status: 'COMPLETE' })),
}));
vi.mock('expo-file-system/legacy', () => ({
  getInfoAsync: vi.fn(async (uri: string) => ({
    exists: mocks.files.has(uri),
    isDirectory: false,
    size: 4096,
  })),
}));
vi.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: vi.fn((uri: string) => ({
      resize: vi.fn(),
      renderAsync: vi.fn(async () => ({
        width: 1500,
        height: 700,
        saveAsync: vi.fn(async () => ({
          uri: `${uri}.upload-${++mocks.uploads}`,
          base64: '/9j/' + 'A'.repeat(200),
        })),
      })),
    })),
  },
}));
vi.mock('@/storage/tokenStorage', () => ({
  tokenStorage: { get: vi.fn(async () => 'test-token') },
}));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { apiBaseUrl: 'http://localhost:5000' } } },
}));
import { ScanLifecycle } from '@/scan/ScanLifecycle';
import { recognizeOnDevice } from '@/scan/recognizeOnDevice';
import { currencyRecognitionModel } from '@/ml/TFLiteCurrencyRecognitionModel';
import { encodeNoteCrop } from '@/security/EncodeNoteCrop';
import { recognizeNoteText } from '@/ocr/OnDeviceOCRService';
import { nativeOCREvidence, parseCurrencyNumerals } from '@/ocr/OCRService';

const geometry = {
  preview: { width: 1000, height: 2000 },
  guide: { x: 0, y: 600, width: 1000, height: 500 },
  fit: 'cover' as const,
  mirrored: false,
};
const high = (value: number) => ({
  denomination: value,
  confidence: 'HIGH',
  visibleNumeral: String(value),
  evidence: [`Large ${value} numeral visible`, `Denomination words for ${value} rupees visible`],
});
const security = (value: number, assessment = 'VISUALLY_CONSISTENT') => ({
  denomination: value,
  imageQuality: 'GOOD',
  securityAssessment: assessment,
  confidence: 'HIGH',
  observations: [
    { feature: 'layout', status: 'PRESENT', reason: 'Visible layout is consistent' },
    { feature: 'numerals', status: 'PRESENT', reason: 'Visible numeral design is consistent' },
  ],
  warnings: [],
  suspiciousEvidence: [],
  denominationEvidence: [],
});
function prepare(
  denomination: '10' | '20' | '50' | '100' | '200' | '500',
  recovered = false,
  confidence?: number,
) {
  const data = new ArrayBuffer(4);
  const scores =
    confidence !== undefined
      ? MODEL_CLASSES.map((value, index) =>
          value === denomination ? confidence : index >= 6 ? 0.001 : (1 - confidence - 0.002) / 5,
        )
      : recovered
        ? [0.3257, 0.3739, 0.2555, 0.0335, 0.0032, 0.0018, 0.0061, 0.0001]
        : MODEL_CLASSES.map((value) => (value === denomination ? 0.95 : 0.05 / 7));
  mocks.predictions.set(data, {
    classIndex: MODEL_CLASSES.indexOf(denomination),
    className: denomination,
    confidence: scores[MODEL_CLASSES.indexOf(denomination)]!,
    scores,
    modelVersion: 'fixture',
  });
  const uri = `file:///scan-${mocks.crops.size}-${denomination}.jpg`;
  const cropUri = uri + '.roi.jpg';
  mocks.files.add(cropUri);
  mocks.crops.set(uri, {
    source: 'GUIDE_ROI',
    tensor: { data } as ROICandidate['tensor'],
    previewUri: uri + '.png',
    stats: { min: 0, max: 255, mean: 127 },
    highResolution: { uri: cropUri, width: 1500, height: 700 },
    quality: unknownAcceptableQuality(),
    rect: { x: 0, y: 0, width: 1500, height: 700 },
    localizationConfidence: 0.95,
  });
  return uri;
}
async function scan(scans: ScanLifecycle, uri: string) {
  const tx = scans.beginScan();
  tx.update({ imageUri: uri, imageWidth: 1500, imageHeight: 700, geometry });
  return scans.runScan(tx.scanId, (transaction) =>
    recognizeOnDevice(
      uri,
      { width: 1500, height: 700 },
      (stage) => transaction.update({ stage }),
      (update) => transaction.setDiagnostics(update),
      geometry,
      (evidence) => transaction.update({ evidence }),
      transaction,
    ),
  );
}
beforeEach(() => {
  mocks.files.clear();
  mocks.crops.clear();
  mocks.predictions.clear();
  mocks.uploads = 0;
  mocks.multipleNotes = false;
  vi.stubGlobal('__DEV__', false);
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.clearAllMocks();
  vi.mocked(recognizeNoteText).mockImplementation(async () => ({
    evidence: null,
    status: 'COMPLETE',
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('actual denomination/recovery/security pipeline across independent scans', () => {
  it('stops before TFLite when the local image check detects multiple notes', async () => {
    mocks.multipleNotes = true;
    const scans = new ScanLifecycle();
    const committed = await scan(scans, prepare('100'));

    expect(committed).toBe(true);
    expect(scans.state.decision?.status).toBe('MULTIPLE_NOTES');
    expect(scans.state.decision?.finalDenomination).toBeNull();
    expect(currencyRecognitionModel.predict).not.toHaveBeenCalled();
  });

  it.each([
    ['500', 0.62, '50'],
    ['10', 0.48, '20'],
  ] as const)(
    'resolves physical-style %s evidence with non-vetoing noisy OCR',
    async (denomination, confidence, noisyOcr) => {
      vi.mocked(recognizeNoteText).mockResolvedValue({
        evidence: parseCurrencyNumerals(noisyOcr, 0.3),
        status: 'COMPLETE',
      });
      const fetcher = vi.fn(async (url: string, init: RequestInit) => {
        const body = JSON.parse(init.body as string);
        return new Response(
          JSON.stringify(
            url.endsWith('/denomination')
              ? { denominationAssessment: high(Number(denomination)) }
              : { evidence: security(Number(body.denomination)) },
          ),
        );
      });
      vi.stubGlobal('fetch', fetcher);
      const scans = new ScanLifecycle();
      await scan(scans, prepare(denomination, false, confidence));
      expect(scans.state.decision).toMatchObject({
        finalDenomination: denomination,
        status: 'SUCCESS_BY_MULTI_EVIDENCE',
        visualSecurity: { assessment: 'VISUALLY_CONSISTENT' },
      });
      expect(scans.state.decision?.reasonCodes).toContain('WEAK_OCR_NON_VETO_CONFLICT');
      expect(console.info).toHaveBeenCalledWith(
        '[CurrencyAI Fusion]',
        expect.objectContaining({
          scanId: scans.state.scanId,
          reliableConflict: false,
          gemini: expect.objectContaining({
            denomination: Number(denomination),
            confidence: 'HIGH',
            status: 'OK',
          }),
        }),
      );
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(
        fetcher.mock.calls.map((call) => new Headers(call[1].headers).get('X-Scan-Id')),
      ).toEqual([scans.state.scanId, scans.state.scanId]);
    },
  );
  it.each(['VISUALLY_CONSISTENT', 'SUSPICIOUS'])(
    'reuses valid nested current-scan %s security without an optional request',
    async (assessment) => {
      const fetcher = vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              denominationAssessment: {
                ...high(20),
                securityAssessment: {
                  assessment,
                  confidence: 'HIGH',
                  observations: ['Visible layout', 'Visible numeral design'],
                },
              },
            }),
          ),
      );
      vi.stubGlobal('fetch', fetcher);
      const scans = new ScanLifecycle();
      await scan(scans, prepare('20', true));
      expect(scans.state.decision).toMatchObject({
        finalDenomination: '20',
        status: 'SUCCESS_BY_MULTI_EVIDENCE',
        visualSecurity: { assessment },
      });
      expect(fetcher).toHaveBeenCalledOnce();
    },
  );
  it('keeps moderate local uncertainty when Gemini fails technically without inventing disagreement', async () => {
    vi.mocked(recognizeNoteText).mockResolvedValue({
      evidence: parseCurrencyNumerals('500', 0.3),
      status: 'COMPLETE',
    });
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ code: 'GEMINI_5XX', secondaryRetryHandled: true }), {
          status: 503,
        }),
    );
    vi.stubGlobal('fetch', fetcher);
    const scans = new ScanLifecycle();
    await scan(scans, prepare('500', false, 0.62));
    expect(scans.state.decision).toMatchObject({
      finalDenomination: null,
      status: 'LOW_CONFIDENCE',
      reasonCodes: expect.arrayContaining(['SECONDARY_ANALYSIS_UNAVAILABLE', 'GEMINI_5XX']),
    });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(console.info).toHaveBeenCalledWith(
      '[CurrencyAI Fusion]',
      expect.objectContaining({
        scanId: scans.state.scanId,
        reliableConflict: false,
        gemini: expect.objectContaining({ status: 'ANALYSIS_UNAVAILABLE' }),
      }),
    );
  });
  it.each(['security-success', 'security-error', 'uncertain-denomination'])(
    'ignores A %s after a full B pipeline has committed',
    async (kind) => {
      let finish!: (response: Response) => void;
      const waiting = Promise.withResolvers<void>();
      let first = true;
      const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
        if (first) {
          first = false;
          waiting.resolve();
          // Deliberately ignore cancellation to exercise the response identity guard.
          return new Promise<Response>((resolve) => {
            finish = resolve;
          });
        }
        const payload = JSON.parse(init.body as string);
        return new Response(JSON.stringify({ evidence: security(Number(payload.denomination)) }));
      });
      vi.stubGlobal('fetch', fetcher);
      const scans = new ScanLifecycle();
      const pendingA = scan(scans, prepare('20', kind === 'uncertain-denomination'));
      await waiting.promise;
      const aId = scans.state.scanId;
      await scan(scans, prepare('500'));
      const bId = scans.state.scanId;
      expect(scans.state.decision?.visualSecurity.assessment).toBe('VISUALLY_CONSISTENT');
      finish(
        kind === 'security-error'
          ? new Response('{"code":"GEMINI_SECURITY_SCHEMA_ERROR"}', { status: 503 })
          : new Response(
              JSON.stringify(
                kind === 'uncertain-denomination'
                  ? {
                      denominationAssessment: {
                        denomination: null,
                        confidence: 'LOW',
                        evidence: [],
                      },
                    }
                  : { evidence: security(20) },
              ),
            ),
      );
      expect(await pendingA).toBe(false);
      expect(scans.state.decision).toMatchObject({
        scanId: bId,
        finalDenomination: '500',
        visualSecurity: { assessment: 'VISUALLY_CONSISTENT' },
      });
      expect(aId).not.toBe(bId);
      expect(console.info).toHaveBeenCalledWith(
        '[CurrencyAI ScanLifecycle] stale-response-ignored',
        expect.objectContaining({ responseScanId: aId, currentScanId: bId }),
      );
    },
  );
  it('runs A500 -> recovered B20 -> C100 with fresh requests, ROI and final decisions', async () => {
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      const payload = JSON.parse(init.body as string);
      return new Response(
        JSON.stringify(
          url.endsWith('/denomination')
            ? { denominationAssessment: high(20) }
            : { evidence: security(Number(payload.denomination)) },
        ),
      );
    });
    vi.stubGlobal('fetch', fetcher);
    const scans = new ScanLifecycle();
    for (const [value, recover] of [
      ['500', false],
      ['20', true],
      ['100', false],
    ] as const) {
      expect(await scan(scans, prepare(value, recover))).toBe(true);
      expect(scans.state.decision?.finalDenomination).toBe(value);
      expect(scans.state.decision?.visualSecurity.assessment).toBe('VISUALLY_CONSISTENT');
      if (recover) expect(scans.state.decision?.status).toBe('SUCCESS_BY_MULTI_EVIDENCE');
    }
    expect(fetcher.mock.calls.map((call) => call[0].split('/').at(-1))).toEqual([
      'security',
      'denomination',
      'security',
      'security',
    ]);
    const ids = fetcher.mock.calls.map((call) => new Headers(call[1].headers).get('X-Scan-Id'));
    expect(ids[1]).toBe(ids[2]);
    expect(new Set(ids).size).toBe(3);
  });
  it('completes ten pipeline scans, recovering each 20 independently and analyzing security each time', async () => {
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      const payload = JSON.parse(init.body as string);
      return new Response(
        JSON.stringify(
          url.endsWith('/denomination')
            ? { denominationAssessment: high(20) }
            : { evidence: security(Number(payload.denomination)) },
        ),
      );
    });
    vi.stubGlobal('fetch', fetcher);
    const scans = new ScanLifecycle();
    const notes = ['20', '50', '100', '200', '500'] as const;
    const crops = new Set<string>();
    for (let index = 0; index < 10; index++) {
      const note = notes[index % notes.length]!;
      await scan(scans, prepare(note, note === '20'));
      expect(scans.state.decision?.finalDenomination).toBe(note);
      expect(scans.state.securityStatus).toBe('COMPLETED');
      crops.add(scans.state.evidence!.uri);
    }
    expect(crops.size).toBe(10);
    expect(fetcher.mock.calls.filter((call) => call[0].endsWith('/security'))).toHaveLength(10);
    expect(fetcher.mock.calls.filter((call) => call[0].endsWith('/denomination'))).toHaveLength(2);
  });
  it('reports missing ROI separately, without submitting an API request', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const uri = prepare('20', true);
    mocks.files.clear();
    const scans = new ScanLifecycle();
    await scan(scans, uri);
    expect(fetcher).not.toHaveBeenCalled();
    expect(scans.state.decision).toMatchObject({
      status: 'PROCESSING_ERROR',
      reasonCodes: expect.arrayContaining(['SCAN_RESOURCE_MISSING']),
    });
    expect(scans.state.decision?.reasonCodes).not.toContain(
      'CURRENCY_DETECTED_DENOMINATION_UNCERTAIN',
    );
  });
  it('distinguishes exhausted valid uncertainty from a technical denomination service failure', async () => {
    const scans = new ScanLifecycle();
    const fetcher = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            denominationAssessment: { denomination: null, confidence: 'LOW', evidence: [] },
          }),
        ),
    );
    vi.stubGlobal('fetch', fetcher);
    await scan(scans, prepare('20', true));
    expect(scans.state.decision?.status).toBe('LOW_CONFIDENCE');
    fetcher.mockImplementation(
      async () =>
        new Response(JSON.stringify({ code: 'DENOMINATION_SECONDARY_SCHEMA_ERROR' }), {
          status: 503,
        }),
    );
    await scan(scans, prepare('20', true));
    expect(scans.state.decision?.status).toBe('LOW_CONFIDENCE');
    expect(scans.state.decision?.reasonCodes).toContain('SECONDARY_ANALYSIS_UNAVAILABLE');
  });
  it('valid UNABLE_TO_VERIFY stays inconclusive; malformed security is a technical failure', async () => {
    const scans = new ScanLifecycle();
    const fetcher = vi.fn(
      async () => new Response(JSON.stringify({ evidence: security(100, 'UNABLE_TO_VERIFY') })),
    );
    vi.stubGlobal('fetch', fetcher);
    await scan(scans, prepare('100'));
    expect(scans.state.securityStatus).toBe('INCONCLUSIVE');
    fetcher.mockImplementation(async () => new Response('{}'));
    await scan(scans, prepare('100'));
    expect(scans.state.decision?.visualSecurity).toMatchObject({
      status: 'ANALYSIS_UNAVAILABLE',
      reasonCode: 'SECURITY_SCHEMA_ERROR',
    });
    expect(scans.state.securityStatus).toBe('FAILED');
  });
  it('preserves a valid current-scan preliminary result when the optional dedicated request fails', async () => {
    const scans = new ScanLifecycle();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            denominationAssessment: high(20),
            securityAssessment: {
              assessment: 'UNABLE_TO_VERIFY',
              confidence: 'LOW',
              observations: [],
              suspiciousObservations: [],
              limitations: ['Some features are obscured'],
            },
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response('{"code":"GEMINI_SECURITY_SCHEMA_ERROR"}', { status: 503 }),
      );
    vi.stubGlobal('fetch', fetcher);
    await scan(scans, prepare('20', true));
    expect(scans.state.decision?.visualSecurity.assessment).toBe('UNABLE_TO_VERIFY');
    expect(scans.state.securityStatus).toBe('INCONCLUSIVE');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it.each([
    'GEMINI_QUOTA_EXHAUSTED',
    'GEMINI_RATE_LIMITED',
    'GEMINI_TEMPORARILY_UNAVAILABLE',
    'GEMINI_TIMEOUT',
    'GEMINI_NETWORK_ERROR',
  ])(
    'preserves local ₹500 SUCCESS without replaying %s or rerunning inference',
    async (category) => {
      const fetcher = vi.fn(
        async () =>
          new Response(JSON.stringify({ code: category, secondaryRetryHandled: true }), {
            status: 503,
          }),
      );
      vi.stubGlobal('fetch', fetcher);
      const scans = new ScanLifecycle();
      await scan(scans, prepare('500'));
      expect(currencyRecognitionModel.predict).toHaveBeenCalledOnce();
      expect(fetcher).toHaveBeenCalledOnce();
      expect(scans.state.decision).toMatchObject({
        finalDenomination: '500',
        status: 'SUCCESS',
        visualSecurity: { status: 'ANALYSIS_UNAVAILABLE', reasonCode: category },
      });
      expect(scans.state.decision?.reasonCodes).not.toContain('MODEL_DISAGREEMENT');
      expect(scans.state.decision?.reasonCodes).not.toContain(
        'CURRENCY_DETECTED_DENOMINATION_UNCERTAIN',
      );
      expect(scans.state.denominationStatus).toBe('RESOLVED');
    },
  );
  it('preserves locally resolved TFLite/OCR ₹500 consensus when Gemini quota is exhausted', async () => {
    vi.mocked(recognizeNoteText).mockResolvedValue({
      evidence: nativeOCREvidence({
        text: 'RESERVE BANK OF INDIA\n₹500',
        elements: [{ text: '₹500', confidence: 0.95 }],
      }),
      status: 'COMPLETE',
    });
    const fetcher = vi.fn(
      async (_url: string) =>
        new Response(
          JSON.stringify({ code: 'GEMINI_QUOTA_EXHAUSTED', secondaryRetryHandled: true }),
          { status: 503 },
        ),
    );
    vi.stubGlobal('fetch', fetcher);
    const scans = new ScanLifecycle();
    await scan(scans, prepare('500', false, 0.7));
    expect(scans.state.decision).toMatchObject({
      finalDenomination: '500',
      status: 'SUCCESS_BY_CONSENSUS',
      decisionSource: 'TFLITE_OCR_CONSENSUS',
      visualSecurity: { status: 'ANALYSIS_UNAVAILABLE', reasonCode: 'GEMINI_QUOTA_EXHAUSTED' },
    });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]?.[0]).toContain('/security');
    expect(scans.state.denominationStatus).toBe('RESOLVED');
  });
  it('uploads from a durable ROI URI and registers only this transaction copy for cleanup', async () => {
    const scans = new ScanLifecycle();
    const tx = scans.beginScan();
    const uri = prepare('100');
    const crop = mocks.crops.get(uri)!;
    const note = { ...crop.highResolution, quality: crop.quality, ocr: null, prediction: null };
    await encodeNoteCrop(note, undefined, tx);
    expect([...tx.resources]).toEqual([note.uri + '.upload-1']);
  });
});

describe('specimen call counts in the real scan orchestrator', () => {
  it.each([0.93, 0.65])(
    'reliable local specimen at ML %s spends zero online requests',
    async (confidence) => {
      vi.mocked(recognizeNoteText).mockResolvedValue({
        evidence: nativeOCREvidence({
          text: 'SPECIMEN',
          elements: [{ text: 'SPECIMEN', confidence: 0.96 }],
        }),
        status: 'COMPLETE',
      });
      const fetcher = vi.fn();
      vi.stubGlobal('fetch', fetcher);
      const scans = new ScanLifecycle();
      await scan(scans, prepare('500', false, confidence));
      expect(scans.state.decision?.visualSecurity.assessment).toBe('SPECIMEN_OR_SAMPLE');
      expect(fetcher).not.toHaveBeenCalled();
    },
  );
  it('Gemini catches a specimen missed by OCR using the one security request', async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ evidence: { ...security(500), documentType: 'SPECIMEN_OR_SAMPLE' } }),
        ),
    );
    vi.stubGlobal('fetch', fetcher);
    const scans = new ScanLifecycle();
    await scan(scans, prepare('500'));
    expect(fetcher).toHaveBeenCalledOnce();
    expect(scans.state.decision?.finalDenomination).toBe('500');
    expect(scans.state.decision?.visualSecurity.assessment).toBe('SPECIMEN_OR_SAMPLE');
  });
  it('weak marking uses the normal single security request without local invalidation', async () => {
    vi.mocked(recognizeNoteText).mockResolvedValue({
      evidence: nativeOCREvidence({
        text: 'SPECIMEN',
        elements: [{ text: 'SPECIMEN', confidence: 0.08 }],
      }),
      status: 'COMPLETE',
    });
    const fetcher = vi.fn(
      async (_url: string, _init: RequestInit) =>
        new Response(
          JSON.stringify({ evidence: { ...security(500), documentType: 'NORMAL_BANKNOTE' } }),
        ),
    );
    vi.stubGlobal('fetch', fetcher);
    const scans = new ScanLifecycle();
    await scan(scans, prepare('500'));
    expect(fetcher).toHaveBeenCalledOnce();
    expect(
      JSON.parse(fetcher.mock.calls[0]?.[1]?.body as string).ocr.specimenEvidence.reliability,
    ).toBe('WEAK');
    expect(scans.state.decision?.visualSecurity.assessment).toBe('VISUALLY_CONSISTENT');
  });
});
