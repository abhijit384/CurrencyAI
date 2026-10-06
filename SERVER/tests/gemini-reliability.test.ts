import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { accessToken } from './fixtures/accessToken.js';
import { env } from '../src/config/env.js';
import { createApp } from '../src/app/createApp.js';
import { requestStructuredEvidence } from '../src/services/geminiStructuredEvidence.js';
import {
  normalizeGeminiSecurityJson,
  parseGeminiJson,
} from '../src/services/geminiResponseBoundary.js';
import { parseSecurityOutput, securityInputSchema } from '../src/validators/security.js';

const original = { key: env.GEMINI_API_KEY, model: env.GEMINI_MODEL };
const quality = {
  acceptable: true,
  blurScore: null,
  brightness: 'good',
  contrast: 'good',
  glareDetected: false,
  multipleNotesLikely: false,
  noteCoverage: null,
  perspectiveAcceptable: null,
  reasonCodes: [],
};
const front = { imageBase64: '/9j/' + 'A'.repeat(200), width: 1800, height: 850 };
const assessment = {
  denomination: 500,
  confidence: 'HIGH',
  visibleNumeral: '500',
  evidence: ['Visible 500 numeral', 'Five hundred rupees words'],
};
const visual = {
  denomination: 500,
  imageQuality: 'GOOD',
  documentType: 'NORMAL_BANKNOTE',
  securityAssessment: 'VISUALLY_CONSISTENT',
  observations: [
    { feature: 'layout', status: 'PRESENT', reason: 'Layout has expected design' },
    { feature: 'numerals', status: 'PRESENT', reason: 'Numerals have expected placement' },
  ],
};
const trace = {
  scanId: 'retry-scan',
  requestId: 'retry-request',
  operation: 'denomination' as const,
};
const probe = () =>
  new Response(JSON.stringify({ supportedGenerationMethods: ['generateContent'] }));
const generated = (value: unknown) =>
  new Response(
    JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(value) }] } }],
    }),
  );
const transport = (failure = vi.fn(), signal?: AbortSignal) =>
  requestStructuredEvidence('test', {}, [front.imageBase64], {}, failure, trace, 25_000, signal);
beforeEach(() => {
  env.GEMINI_API_KEY = 'test-secret-key';
  env.GEMINI_MODEL = 'test-model';
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => {
  env.GEMINI_API_KEY = original.key;
  env.GEMINI_MODEL = original.model;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('one bounded Gemini retry and safe failure categories', () => {
  it('waits for the configured delay before its only retry', async () => {
    vi.useFakeTimers();
    try {
      const fetcher = vi.fn().mockResolvedValueOnce(probe())
        .mockResolvedValueOnce(new Response('{}', { status: 503 }))
        .mockResolvedValueOnce(generated({ denominationAssessment: assessment }));
      vi.stubGlobal('fetch', fetcher);
      const result = requestStructuredEvidence('test', {}, [front.imageBase64], {}, undefined, trace, 25_000, undefined, { retryDelayMs: 2000 });
      await vi.advanceTimersByTimeAsync(1999);
      expect(fetcher).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(1);
      expect(await result).toEqual({ denominationAssessment: assessment });
      expect(fetcher).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    [429, 'GEMINI_RATE_LIMITED'],
    [502, 'GEMINI_TEMPORARILY_UNAVAILABLE'],
    [503, 'GEMINI_TEMPORARILY_UNAVAILABLE'],
    [504, 'GEMINI_TIMEOUT'],
  ])('retries transient HTTP %i once and returns useful evidence', async (status, category) => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(probe())
      .mockResolvedValueOnce(new Response('{}', { status: Number(status) }))
      .mockResolvedValueOnce(generated({ denominationAssessment: assessment }));
    vi.stubGlobal('fetch', fetcher);
    const failure = vi.fn();
    expect(await transport(failure)).toEqual({ denominationAssessment: assessment });
    expect(failure).not.toHaveBeenCalled();
    expect(fetcher).toHaveBeenCalledTimes(3); // one probe, initial POST and one retry
    expect(fetcher.mock.calls[1]?.[1].body).toBe(fetcher.mock.calls[2]?.[1].body);
    expect(fetcher.mock.calls[1]?.[1].signal).not.toBe(fetcher.mock.calls[2]?.[1].signal);
    expect(console.warn).toHaveBeenCalledWith(
      '[CurrencyAI Gemini] failure',
      expect.objectContaining({ ...trace, category, httpStatus: status, retryable: true }),
    );
    expect(console.info).toHaveBeenCalledWith(
      '[CurrencyAI Gemini] timing',
      expect.objectContaining({ ...trace, retryCount: 1, httpStatus: 200 }),
    );
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain('test-secret-key');
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain(front.imageBase64);
  });
  it.each([
    [400, 'GEMINI_REQUEST_VALIDATION_ERROR'],
    [401, 'GEMINI_AUTH_ERROR'],
    [403, 'GEMINI_AUTH_ERROR'],
    [404, 'GEMINI_MODEL_ERROR'],
  ])('does not retry permanent HTTP %i', async (status, category) => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(probe())
      .mockResolvedValueOnce(new Response('{}', { status: Number(status) }));
    vi.stubGlobal('fetch', fetcher);
    const failure = vi.fn();
    expect(await transport(failure)).toBeNull();
    expect(failure).toHaveBeenCalledWith(category);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(console.warn).toHaveBeenCalledWith(
      '[CurrencyAI Gemini] failure',
      expect.objectContaining({ category, httpStatus: status, retryable: false }),
    );
  });
  it.each([
    ['TypeError', 'GEMINI_NETWORK_ERROR'],
    ['TimeoutError', 'GEMINI_TIMEOUT'],
  ])('retries a transient %s once', async (name, category) => {
    const error =
      name === 'TypeError'
        ? new TypeError('private vendor details')
        : new Error('private vendor details');
    error.name = name;
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(probe())
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(generated({ denominationAssessment: assessment }));
    vi.stubGlobal('fetch', fetcher);
    expect(await transport()).toEqual({ denominationAssessment: assessment });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(console.warn).toHaveBeenCalledWith(
      '[CurrencyAI Gemini] failure',
      expect.objectContaining({ category, retryable: true }),
    );
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
      'private vendor details',
    );
  });
  it('stops after two transient generation failures', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(probe())
      .mockImplementation(async () => new Response('{}', { status: 503 }));
    vi.stubGlobal('fetch', fetcher);
    const failure = vi.fn();
    expect(await transport(failure)).toBeNull();
    expect(failure).toHaveBeenCalledOnce();
    expect(failure).toHaveBeenCalledWith('GEMINI_TEMPORARILY_UNAVAILABLE');
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it('shares the one retry budget between capability and generation failures', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(probe())
      .mockResolvedValueOnce(new Response('{}', { status: 503 }));
    vi.stubGlobal('fetch', fetcher);
    expect(await transport()).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(fetcher.mock.calls.filter((call) => call[1].method === 'POST')).toHaveLength(1);
  });
  it('cancels backoff without retrying an abandoned scan', async () => {
    const owner = new AbortController();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(probe())
      .mockResolvedValueOnce(new Response('{}', { status: 503 }));
    vi.stubGlobal('fetch', fetcher);
    const pending = transport(vi.fn(), owner.signal);
    await vi.waitFor(() =>
      expect(console.info).toHaveBeenCalledWith('[CurrencyAI Gemini] retry', expect.any(Object)),
    );
    owner.abort();
    expect(await pending).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it.each([
    { candidates: [] },
    { candidates: [{ finishReason: 'MAX_TOKENS' }] },
    { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{broken' }] } }] },
  ])('does not retry invalid/blocked/truncated responses', async (value) => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(probe())
      .mockResolvedValueOnce(new Response(JSON.stringify(value)));
    vi.stubGlobal('fetch', fetcher);
    const failure = vi.fn();
    expect(await transport(failure)).toBeNull();
    expect(failure).toHaveBeenCalledWith('GEMINI_INVALID_RESPONSE');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe('authenticated routes and canonical response normalization', () => {
  it.each(['denomination', 'security'])(
    '%s 503 then 200 resolves ₹500 with retryCount 1',
    async (operation) => {
      const result = operation === 'denomination' ? { denominationAssessment: assessment } : visual;
      const fetcher = vi.fn();
      if (operation === 'denomination') fetcher.mockResolvedValueOnce(probe());
      fetcher
        .mockResolvedValueOnce(new Response('{}', { status: 503 }))
        .mockResolvedValueOnce(generated(result));
      vi.stubGlobal('fetch', fetcher);
      const classes = ['10', '20', '50', '100', '200', '500', 'UNSUPPORTED_2000', 'OTHER_INVALID'];
      const scores = [0.08, 0.08, 0.08, 0.06, 0.06, 0.62, 0.01, 0.01];
      const body =
        operation === 'denomination'
          ? {
              front,
              quality,
              ocr: null,
              predictions: classes.map((className, i) => ({ className, score: scores[i] })),
            }
          : { front, quality, ocr: null, denomination: '500', confidence: 0.95 };
      const auth = accessToken('retry-route-' + operation);
      const response = await request(createApp())
        .post('/analysis/' + operation)
        .set('Authorization', 'Bearer ' + auth)
        .set('X-Scan-Id', 'route-' + operation)
        .send(body);
      expect(response.status).toBe(200);
      expect(
        operation === 'denomination'
          ? response.body.denominationAssessment
          : response.body.evidence,
      ).toMatchObject({ denomination: 500 });
      if (operation === 'security')
        expect(response.body.evidence.securityAssessment).toBe('VISUALLY_CONSISTENT');
      expect(console.info).toHaveBeenCalledWith(
        '[CurrencyAI Gemini] timing',
        expect.objectContaining({ scanId: 'route-' + operation, operation, retryCount: 1 }),
      );
      expect(fetcher).toHaveBeenCalledTimes(operation === 'denomination' ? 3 : 2);
    },
  );
  it('accepts one complete JSON fence and defaults omitted optional arrays only', () => {
    expect(parseGeminiJson(' \n```json\n' + JSON.stringify(visual) + '\n```\n')).toEqual(visual);
    expect(parseSecurityOutput(normalizeGeminiSecurityJson(visual))).toMatchObject({
      denominationEvidence: [],
      suspiciousEvidence: [],
      warnings: [],
    });
    expect(() => parseGeminiJson('text before ' + JSON.stringify(visual))).toThrow();
    expect(() =>
      parseSecurityOutput(normalizeGeminiSecurityJson({ ...visual, warnings: 'invalid' })),
    ).toThrow();
    expect(() =>
      parseSecurityOutput(normalizeGeminiSecurityJson({ ...visual, warnings: [100] })),
    ).toThrow();
    const { securityAssessment: _, ...missing } = visual;
    expect(() => parseSecurityOutput(normalizeGeminiSecurityJson(missing))).toThrow();
  });
  it('uses the same reliable conflicting OCR policy for recovered security requests', () => {
    const base = {
      front,
      quality,
      ocr: {
        rawText: '50 500',
        detectedNumerals: ['50', '500'],
        denominationCandidate: '500',
        confidenceOrNull: 0.3,
        unsupported2000Evidence: false,
        denominationEvidence: {
          reliability: 'CONFLICTING',
          detectedDenominations: [50, 500],
          reliableDenominations: [],
          primaryDenomination: 500,
          rawRelevantText: ['50 500'],
          reasonCodes: [],
        },
      },
      denomination: '500',
      confidence: 0.62,
      scores: [0.08, 0.08, 0.08, 0.06, 0.06, 0.62, 0.01, 0.01],
      decisionSource: 'TFLITE_GEMINI_CONSENSUS',
      denominationAssessment: assessment,
    };
    expect(securityInputSchema.safeParse(base).success).toBe(true);
    expect(
      securityInputSchema.safeParse({
        ...base,
        ocr: {
          ...base.ocr,
          denominationEvidence: {
            ...base.ocr.denominationEvidence,
            reliableDenominations: [50, 500],
          },
        },
      }).success,
    ).toBe(false);
  });
});
