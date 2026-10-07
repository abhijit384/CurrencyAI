import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ROICandidate } from '@/ml/CurrencyImagePreprocessor';
import { MODEL_CLASSES } from '@/types/recognition';
import { unknownAcceptableQuality } from '@/camera/ImageQualityAnalyzer';

(globalThis as any).__DEV__ = true;

const nativeMocks = vi.hoisted(() => ({
  loadCount: 0,
  mockRun: vi.fn(),
  failNextLoad: false,
  loadDelayMs: 0,
  consoleInfo: [] as unknown[][],
  consoleError: [] as unknown[][],
}));

vi.mock('react-native-fast-tflite', () => ({
  loadTensorflowModel: vi.fn(async () => {
    nativeMocks.loadCount++;
    if (nativeMocks.loadDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, nativeMocks.loadDelayMs));
    }
    if (nativeMocks.failNextLoad) {
      const err = new Error('java.net.MalformedURLException: no protocol: assets_models_currencyai_mobilenetv3_float16');
      err.name = 'MalformedURLException';
      throw err;
    }
    return {
      inputs: [{ shape: [1, 224, 224, 3], dataType: 'float32' }],
      outputs: [{ shape: [1, 8], dataType: 'float32' }],
      run: nativeMocks.mockRun,
    };
  }),
}));
vi.mock('@/camera/MultipleNoteCheck', () => ({ hasMultipleNotes: vi.fn(async () => false) }));

vi.mock('@/ocr/OnDeviceOCRService', () => ({
  recognizeNoteText: vi.fn(async () => ({
    evidence: {
      rawText: '100 RESERVE BANK OF INDIA',
      numerals: ['100'],
      has2000Numeral: false,
      hasMahatmaGandhiText: true,
      hasReserveBankText: true,
      hasRupeeSymbol: true,
      reliability: 'STRONG',
      confidence: 0.95,
      denominationCandidate: '100',
    },
    status: 'COMPLETE',
  })),
}));

vi.mock('@/ml/CurrencyImagePreprocessor', () => ({
  preprocessCurrencyImage: vi.fn(async () => {
    const tensor = {
      data: new ArrayBuffer(1 * 224 * 224 * 3 * 4),
      shape: [1, 224, 224, 3] as const,
      dtype: 'float32' as const,
      channelOrder: 'RGB' as const,
      valueRange: [0, 255] as const,
    };
    const cand: ROICandidate = {
      previewUri: 'file:///preview.jpg',
      quality: {
        acceptable: true,
        blurScore: null,
        brightness: 'good',
        contrast: 'good',
        glareDetected: false,
        noteCoverage: 0.85,
        perspectiveAcceptable: true,
        multipleNotesLikely: false,
        reasonCodes: [],
      },
      stats: { min: 10, max: 240, mean: 120 },
      tensor,
      source: 'GUIDE_ROI',
      localizationConfidence: 0.9,
      rect: { x: 0, y: 0, width: 224, height: 224 },
      highResolution: { uri: 'file:///high.jpg', width: 1500, height: 700 },
    };
    return {
      previewUri: cand.previewUri,
      tensor,
      quality: cand.quality,
      stats: cand.stats,
      primaryCandidate: cand,
      candidates: [cand],
      mapping: {},
      highResolution: { uri: 'file:///high.jpg', width: 1500, height: 700 },
    };
  }),
}));

vi.mock('expo-file-system/legacy', () => ({
  getInfoAsync: vi.fn(async () => ({ exists: true, isDirectory: false, size: 4096 })),
}));

vi.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: vi.fn(() => ({
      resize: vi.fn(),
      renderAsync: vi.fn(async () => ({
        width: 1500,
        height: 700,
        saveAsync: vi.fn(async () => ({
          uri: 'file:///upload.jpg',
          base64: '/9j/4AAQSkZJRg==',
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

import {
  TFLiteCurrencyRecognitionModel,
  currencyRecognitionModel,
  ensureCurrencyModelLoaded,
  preloadCurrencyModel,
} from '@/ml/TFLiteCurrencyRecognitionModel';
import { ScanLifecycle, StaleScanError } from '@/scan/ScanLifecycle';
import { recognizeOnDevice } from '@/scan/recognizeOnDevice';

describe('TFLite Model Lifecycle and Cold-Start Recognition', () => {
  const originalInfo = console.info;
  const originalError = console.error;

  beforeEach(() => {
    nativeMocks.loadCount = 0;
    nativeMocks.failNextLoad = false;
    nativeMocks.loadDelayMs = 0;
    nativeMocks.consoleInfo = [];
    nativeMocks.consoleError = [];
    nativeMocks.mockRun.mockReset();
    // Default mock inference output: class "100" (index 3 in MODEL_CLASSES)
    // MODEL_CLASSES: ['10', '20', '50', '100', '200', '500', 'UNSUPPORTED_2000', 'OTHER_INVALID']
    nativeMocks.mockRun.mockResolvedValue([
      new Float32Array([0.01, 0.01, 0.01, 0.94, 0.01, 0.01, 0.005, 0.005]),
    ]);

    console.info = (...args: unknown[]) => {
      nativeMocks.consoleInfo.push(args);
      originalInfo(...args);
    };
    console.error = (...args: unknown[]) => {
      nativeMocks.consoleError.push(args);
      originalError(...args);
    };

    void currencyRecognitionModel.dispose();
  });

  afterEach(async () => {
    console.info = originalInfo;
    console.error = originalError;
    await currencyRecognitionModel.dispose();
  });

  it('Section 11: Release-like cold start waits for model load and succeeds (not MODEL_UNAVAILABLE)', async () => {
    expect(currencyRecognitionModel.isLoaded).toBe(false);
    nativeMocks.loadDelayMs = 25; // Model takes time to initialize natively

    const lifecycle = new ScanLifecycle();
    const transaction = lifecycle.beginScan();
    const geometry = {
      preview: { width: 1000, height: 2000 },
      guide: { x: 0, y: 600, width: 1000, height: 500 },
      fit: 'cover' as const,
      mirrored: false,
    };

    // User starts scan immediately while model is not loaded yet
    const decision = await recognizeOnDevice(
      'file:///photo.jpg',
      { width: 1000, height: 2000 },
      () => {},
      () => {},
      geometry,
      () => {},
      transaction,
    );

    // Recognition must NOT fail with MODEL_UNAVAILABLE
    expect(decision.status).not.toBe('MODEL_UNAVAILABLE');
    expect(decision.finalDenomination).toBe('100');
    expect(currencyRecognitionModel.isLoaded).toBe(true);

    // Check diagnostics logs (Section 7)
    const startLog = nativeMocks.consoleInfo.find((entry) => entry[0] === '[CurrencyAI TFLite]' && (entry[1] as any)?.phase === 'LOAD_START');
    const successLog = nativeMocks.consoleInfo.find((entry) => entry[0] === '[CurrencyAI TFLite]' && (entry[1] as any)?.phase === 'LOAD_SUCCESS');
    expect(startLog).toBeDefined();
    expect(successLog).toBeDefined();
    expect((successLog![1] as any).inputShape).toEqual([1, 224, 224, 3]);
    expect((successLog![1] as any).outputShape).toEqual([1, 8]);
  });

  it('Section 12: Concurrent load from preload and scan shares one promise and produces one instance', async () => {
    expect(currencyRecognitionModel.isLoaded).toBe(false);
    nativeMocks.loadDelayMs = 30;

    // Both preload and scan request the model concurrently
    preloadCurrencyModel();
    const loadPromise = ensureCurrencyModelLoaded();

    const [model1, model2] = await Promise.all([
      ensureCurrencyModelLoaded(),
      loadPromise,
    ]);

    expect(model1).toBe(model2);
    expect(nativeMocks.loadCount).toBe(1);
    expect(currencyRecognitionModel.isLoaded).toBe(true);
  });

  it('Section 13: Warm scan reuses existing model without reload or MODEL_UNAVAILABLE', async () => {
    // Warm up model
    await ensureCurrencyModelLoaded();
    expect(currencyRecognitionModel.isLoaded).toBe(true);
    expect(nativeMocks.loadCount).toBe(1);

    const lifecycle = new ScanLifecycle();
    const transaction = lifecycle.beginScan();
    const geometry = {
      preview: { width: 1000, height: 2000 },
      guide: { x: 0, y: 600, width: 1000, height: 500 },
      fit: 'cover' as const,
      mirrored: false,
    };

    const decision = await recognizeOnDevice(
      'file:///photo2.jpg',
      { width: 1000, height: 2000 },
      () => {},
      () => {},
      geometry,
      () => {},
      transaction,
    );

    expect(decision.status).not.toBe('MODEL_UNAVAILABLE');
    expect(decision.finalDenomination).toBe('100');
    // Did NOT load again
    expect(nativeMocks.loadCount).toBe(1);
  });

  it('Section 14: Actual native model load rejection produces MODEL_UNAVAILABLE and logs LOAD_FAILED', async () => {
    expect(currencyRecognitionModel.isLoaded).toBe(false);
    nativeMocks.failNextLoad = true;

    const lifecycle = new ScanLifecycle();
    const transaction = lifecycle.beginScan();
    const geometry = {
      preview: { width: 1000, height: 2000 },
      guide: { x: 0, y: 600, width: 1000, height: 500 },
      fit: 'cover' as const,
      mirrored: false,
    };

    const decision = await recognizeOnDevice(
      'file:///photo3.jpg',
      { width: 1000, height: 2000 },
      () => {},
      () => {},
      geometry,
      () => {},
      transaction,
    );

    // Truly unavailable because native loading rejected
    expect(decision.status).toBe('MODEL_UNAVAILABLE');
    expect(decision.finalDenomination).toBeNull();
    expect(decision.reasonCodes).toContain('ML_UNAVAILABLE');

    // Section 7 failure diagnostics
    const failLog = nativeMocks.consoleError.find((entry) => entry[0] === '[CurrencyAI TFLite]' && (entry[1] as any)?.phase === 'LOAD_FAILED');
    expect(failLog).toBeDefined();
    expect((failLog![1] as any).errorName).toBe('MalformedURLException');
  });

  it('Section 9: Stale scan cancelled during model load throws StaleScanError and does not commit', async () => {
    expect(currencyRecognitionModel.isLoaded).toBe(false);
    nativeMocks.loadDelayMs = 50;

    const lifecycle = new ScanLifecycle();
    const transaction = lifecycle.beginScan();
    const geometry = {
      preview: { width: 1000, height: 2000 },
      guide: { x: 0, y: 600, width: 1000, height: 500 },
      fit: 'cover' as const,
      mirrored: false,
    };

    // Start recognition in flight
    const scanPromise = recognizeOnDevice(
      'file:///photo4.jpg',
      { width: 1000, height: 2000 },
      () => {},
      () => {},
      geometry,
      () => {},
      transaction,
    );

    // User navigates away / cancels scan while model is loading
    transaction.retire();

    await expect(scanPromise).rejects.toThrow(StaleScanError);

    // Lifecycle did not commit stale scan
    expect(lifecycle.state.decision).toBeNull();
    expect(lifecycle.state.denominationStatus).toBe('NOT_STARTED');
  });
});
