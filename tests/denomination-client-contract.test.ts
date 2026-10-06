vi.mock('expo-file-system/legacy', () => ({
  getInfoAsync: vi.fn(async () => ({ exists: true, isDirectory: false, size: 1024 })),
}));
import { vi, describe, expect, it, afterEach } from 'vitest';
vi.mock('@/security/EncodeNoteCrop', () => ({
  encodeNoteCrop: vi.fn(async () => ({
    imageBase64: '/9j/' + 'A'.repeat(200),
    width: 1500,
    height: 700,
    mimeType: 'image/jpeg',
  })),
}));

vi.mock('react-native', () => ({}));
vi.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: vi.fn() },
  SaveFormat: { JPEG: 'jpeg' },
}));
vi.mock('@/storage/tokenStorage', () => ({
  tokenStorage: { get: vi.fn(async () => null), set: vi.fn(), clear: vi.fn() },
}));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { apiBaseUrl: 'http://127.0.0.1:5000' } } },
}));

import {
  serializeDenominationRequestPayload,
  requestDenominationEvidence,
  denominationFailureCode,
} from '@/decision/DenominationClient';
import { ApiError } from '@/api/client';
import { unknownAcceptableQuality } from '@/camera/ImageQualityAnalyzer';
import type { NoteEvidence } from '@/security/SecurityTypes';
import { MODEL_CLASSES } from '@/types/recognition';
afterEach(() => vi.unstubAllGlobals());

describe('secondary recovery transport and pending lifecycle', () => {
  const note: NoteEvidence = {
    uri: 'file:///durable/selected.jpg',
    width: 1500,
    height: 700,
    roiSource: 'GUIDE_ROI',
    quality: unknownAcceptableQuality(),
    ocr: null,
    prediction: {
      classIndex: 1,
      className: '20',
      confidence: 0.4,
      scores: [0.3, 0.4, 0.2, 0.05, 0.02, 0.01, 0.01, 0.01],
      modelVersion: 'test',
    },
  };
  const assessment = {
    denomination: 20,
    confidence: 'HIGH',
    evidence: ['Numeral 20 visible', 'Twenty rupees words visible'],
  };
  it('awaits authenticated endpoint completion before returning final evidence', async () => {
    vi.stubGlobal('__DEV__', false);
    let finish!: (response: Response) => void;
    const fetcher = vi.fn(
      (_url: string, _init?: RequestInit) =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetcher);
    let completed = false;
    const pending = requestDenominationEvidence(note).then((value) => {
      completed = true;
      return value;
    });
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    expect(completed).toBe(false);
    const payload = JSON.parse(fetcher.mock.calls[0]![1]!.body as string);
    expect(payload.front).toMatchObject({ width: 1500, height: 700, mimeType: 'image/jpeg' });
    expect(fetcher.mock.calls[0]![0]).toContain('/analysis/denomination');
    finish(new Response(JSON.stringify({ denominationAssessment: assessment })));
    expect(await pending).toMatchObject(assessment);
  });
  it('malformed schema returns no evidence and surfaces exact category', async () => {
    vi.stubGlobal('__DEV__', false);
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ denominationAssessment: { confidence: 'HIGH' } })),
      ),
    );
    const failure = vi.fn();
    expect(await requestDenominationEvidence(note, undefined, failure)).toBeNull();
    expect(failure).toHaveBeenCalledWith('DENOMINATION_SECONDARY_SCHEMA_ERROR');
  });
  it.each([
    [new ApiError('NETWORK_ERROR', ''), 'DENOMINATION_SECONDARY_NETWORK_ERROR'],
    [new ApiError('TIMEOUT', ''), 'DENOMINATION_SECONDARY_TIMEOUT'],
    [new ApiError('HTTP_401', '', { status: 401 }), 'DENOMINATION_SECONDARY_HTTP_ERROR'],
    [
      new ApiError('HTTP_503', '', {
        status: 503,
        serverCode: 'DENOMINATION_EVIDENCE_UNAVAILABLE',
      }),
      'DENOMINATION_SECONDARY_GEMINI_ERROR',
    ],
    [
      new ApiError('HTTP_400', '', { status: 400, serverCode: 'VALIDATION_ERROR' }),
      'DENOMINATION_SECONDARY_SCHEMA_ERROR',
    ],
  ])('classifies safe failures without logging request data', (error, expected) => {
    expect(denominationFailureCode(error)).toBe(expected);
  });
});

describe('DenominationClient serialization contract', () => {
  const mockNote: NoteEvidence = {
    uri: 'file:///path/to/crop.jpg',
    width: 1920,
    height: 1080,
    prediction: {
      classIndex: 3,
      className: '100',
      confidence: 0.6139785647,
      scores: [0.005, 0.005, 0.3664285839, 0.6139785647, 0.003, 0.003, 0.001, 0.0025928514],
      modelVersion: 'mobilenetv3_float16',
    },
    ocr: {
      rawText:
        '1AL 350018\n50\nMAHATMACANDHA\nRESERVE BANK OF INDIA\nANNITLUD OY H CUNTIAL OOVN\n750\n1AL 350018',
      detectedNumerals: ['50'],
      denominationCandidate: '50',
      confidenceOrNull: 0.72265625,
      unsupported2000Evidence: false,
      denominationEvidence: {
        detectedDenominations: [50],
        primaryDenomination: 50,
        reliability: 'WEAK',
        confidence: 0.72265625,
        evidence: [
          {
            raw: '50',
            normalized: '50',
            type: 'NUMERAL',
            confidence: 0.72265625,
          },
        ],
        reliableDenominations: [],
        rawRelevantText: ['50'],
        reasonCodes: ['PARSED_CURRENCY_NUMERALS'],
      },
    },
    quality: {
      acceptable: true,
      blurScore: null,
      brightness: 'good',
      contrast: 'good',
      glareDetected: false,
      noteCoverage: null,
      perspectiveAcceptable: null,
      multipleNotesLikely: false,
      reasonCodes: [],
    },
  };

  it('serializes exact Vivo V20 scan data into canonical server contract', () => {
    const front = {
      imageBase64: '/9j/' + 'A'.repeat(200),
      width: 1920,
      height: 1080,
    };

    const payload = serializeDenominationRequestPayload(front, mockNote);

    expect(payload.front.imageBase64).toBe('/9j/' + 'A'.repeat(200));
    expect(payload.front.width).toBe(1920);
    expect(payload.front.height).toBe(1080);
    expect(payload.front.mimeType).toBe('image/jpeg');

    expect(payload.predictions).toHaveLength(8);
    expect(payload.predictions[0]?.className).toBe('10');
    expect(payload.predictions[3]?.className).toBe('100');
    expect(payload.predictions[3]?.score).toBeCloseTo(0.6139785647);
    expect(payload.predictions[2]?.className).toBe('50');
    expect(payload.predictions[2]?.score).toBeCloseTo(0.3664285839);

    expect(payload.ocr?.denominationCandidate).toBe('50');
    expect(payload.ocr?.confidenceOrNull).toBe(0.72265625);
    expect(payload.ocr?.denominationEvidence?.primaryDenomination).toBe(50);
    expect(payload.ocr?.denominationEvidence?.reliability).toBe('WEAK');
    expect(payload.ocr?.denominationEvidence?.evidence).toHaveLength(1);
    expect(payload.ocr?.denominationEvidence?.confidence).toBe(0.72265625);

    expect(payload.quality.acceptable).toBe(true);
    expect(payload.quality.multipleNotesLikely).toBe(false);
  });

  it('cleans Android newlines and data URI prefixes from base64', () => {
    const frontWithNewlines = {
      imageBase64: 'data:image/jpeg;base64,/9j/' + 'A'.repeat(50) + '\r\n\n' + 'A'.repeat(50),
      width: 1800,
      height: 900,
    };

    const payload = serializeDenominationRequestPayload(frontWithNewlines, mockNote);
    expect(payload.front.imageBase64).toBe('/9j/' + 'A'.repeat(100));
    expect(payload.front.imageBase64).not.toContain('data:image');
    expect(payload.front.imageBase64).not.toContain('\n');
    expect(payload.front.imageBase64).not.toContain('\r');
  });

  it('supports null ocr gracefully', () => {
    const noteWithoutOcr = { ...mockNote, ocr: null };
    const front = { imageBase64: '/9j/' + 'B'.repeat(100), width: 1200, height: 600 };
    const payload = serializeDenominationRequestPayload(front, noteWithoutOcr);

    expect(payload.ocr).toBeNull();
    expect(payload.predictions).toHaveLength(MODEL_CLASSES.length);
  });

  it('throws when prediction is missing', () => {
    const noteWithoutPrediction = { ...mockNote, prediction: null };
    const front = { imageBase64: '/9j/' + 'C'.repeat(100), width: 1200, height: 600 };

    expect(() => serializeDenominationRequestPayload(front, noteWithoutPrediction)).toThrow(
      'PREDICTION_REQUIRED',
    );
  });
});
