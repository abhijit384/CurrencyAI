import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { accessToken } from './fixtures/accessToken.js';
import { createApp } from '../src/app/createApp.js';
import { env } from '../src/config/env.js';
import { requestStructuredEvidence } from '../src/services/geminiStructuredEvidence.js';
import {
  completeGeminiUsage,
  createGeminiRequestRecorder,
  runGeminiUsageScope,
  trackGeminiOperation,
} from '../src/services/geminiUsage.js';

const original = { key: env.GEMINI_API_KEY, model: env.GEMINI_MODEL, mode: env.NODE_ENV };
const front = { imageBase64: '/9j/' + 'PRIVATEIMAGE'.repeat(30), width: 1800, height: 850 };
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
const securityInput = { front, quality, ocr: null, denomination: '500', confidence: 0.95 };
const denominationInput = {
  front,
  quality,
  ocr: null,
  predictions: ['10', '20', '50', '100', '200', '500', 'UNSUPPORTED_2000', 'OTHER_INVALID'].map(
    (className, index) => ({
      className,
      score: [0.08, 0.08, 0.08, 0.06, 0.06, 0.62, 0.01, 0.01][index],
    }),
  ),
};
const denominationOutput = {
  denominationAssessment: {
    denomination: 500,
    confidence: 'HIGH',
    visibleNumeral: '500',
    evidence: ['Visible 500 numeral', 'Five hundred rupees words'],
  },
};
const visualOutput = {
  denomination: 500,
  imageQuality: 'GOOD',
  documentType: 'NORMAL_BANKNOTE',
  securityAssessment: 'VISUALLY_CONSISTENT',
  observations: [
    { feature: 'layout', status: 'PRESENT', reason: 'Layout has expected design' },
    { feature: 'numerals', status: 'PRESENT', reason: 'Numerals have expected placement' },
  ],
};
const probe = () =>
  new Response(JSON.stringify({ supportedGenerationMethods: ['generateContent'] }));
const generated = (value: unknown) =>
  new Response(
    JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(value) }] } }],
    }),
  );
function usageLogs(scanId: string) {
  return vi
    .mocked(console.info)
    .mock.calls.filter(
      ([label, value]) => label === '[CurrencyAI Gemini Usage]' && value.scanId === scanId,
    )
    .map(([, value]) => value);
}
function transport(scanId: string, signal?: AbortSignal) {
  return requestStructuredEvidence(
    'test',
    {},
    [front.imageBase64],
    {},
    undefined,
    { scanId, operation: 'security' },
    25_000,
    signal,
  );
}
beforeEach(() => {
  env.GEMINI_API_KEY = 'PRIVATE_TEST_KEY';
  env.GEMINI_MODEL = 'gemini-' + Date.now() + '.' + Math.floor(Math.random() * 1000000) + '-flash';
  // Exercise the actual production/development five-minute cache policy, without changing it.
  env.NODE_ENV = 'development';
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  env.GEMINI_API_KEY = original.key;
  env.GEMINI_MODEL = original.model;
  env.NODE_ENV = original.mode;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('actual Gemini fetch accounting and scan completion', () => {
  it('logs support provider requests without counting them as scan Gemini usage', () => {
    const scanId = randomUUID();
    runGeminiUsageScope('support-user', scanId, () => {
      createGeminiRequestRecorder({
        scanId,
        operation: 'support',
        provider: 'gemini',
        model: 'gemini-3.6-flash',
      })('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent');
    });

    expect(console.info).toHaveBeenCalledWith('[CurrencyAI AI Provider] request', {
      scanId,
      provider: 'gemini',
      model: 'gemini-3.6-flash',
      operation: 'support',
      endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent',
      retryAttempt: 0,
    });
    expect(usageLogs(scanId)).toEqual([]);
    expect(completeGeminiUsage('support-user', scanId)).toMatchObject({
      denominationRequests: 0,
      securityRequests: 0,
      totalGeminiRequests: 0,
    });
  });

  it.each(['VISUALLY_CONSISTENT', 'SUSPICIOUS'])(
    'counts security = 1 even with a cold cache, preserving %s',
    async (assessment) => {
      const app = createApp();
      const auth = 'Bearer ' + accessToken(randomUUID());
      const fetcher = vi.fn(async (_url: string, init: RequestInit) =>
        init.method === 'POST'
          ? generated({ ...visualOutput, securityAssessment: assessment })
          : probe(),
      );
      vi.stubGlobal('fetch', fetcher);
      for (const [scanId, count] of [
        ['cold', 1],
        ['warm', 1],
      ] as const) {
        const response = await request(app)
          .post('/analysis/security')
          .set('Authorization', auth)
          .set('X-Scan-Id', scanId)
          .send(securityInput);
        expect(response.status).toBe(200);
        expect(response.body.evidence.securityAssessment).toBe(assessment);
        const completion = await request(app)
          .post('/analysis/gemini-usage/complete')
          .set('Authorization', auth)
          .set('X-Scan-Id', scanId);
        expect(completion.body.summary).toEqual({
          scanId,
          denominationRequests: 0,
          securityRequests: count,
          retries: 0,
          totalGeminiRequests: count,
        });
        expect(usageLogs(scanId).map((entry) => entry.requestNumber)).toEqual([1]);
        expect(usageLogs(scanId).every((entry) => entry.retryAttempt === 0)).toBe(true);
      }
      expect(fetcher).toHaveBeenCalledTimes(2); // Completion does not call Gemini.
      const safeLogs = JSON.stringify(vi.mocked(console.info).mock.calls);
      expect(safeLogs).not.toContain(env.GEMINI_API_KEY);
      expect(safeLogs).not.toContain(front.imageBase64);
      expect(usageLogs('cold')[0].endpoint).toContain(':generateContent');
      expect(usageLogs('warm')[0].endpoint).toContain(':generateContent');
    },
  );
  it('counts cold recovery plus security = 3 and warm recovery plus security = 2', async () => {
    const app = createApp();
    const auth = 'Bearer ' + accessToken(randomUUID());
    const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
      if (init.method !== 'POST') return probe();
      const context = JSON.parse(JSON.parse(init.body as string).contents[0].parts[0].text);
      return generated(context.task ? denominationOutput : visualOutput);
    });
    vi.stubGlobal('fetch', fetcher);
    for (const [scanId, denominationRequests] of [
      ['recovery-cold', 2],
      ['recovery-warm', 1],
    ] as const) {
      const denomination = await request(app)
        .post('/analysis/denomination')
        .set('Authorization', auth)
        .set('X-Scan-Id', scanId)
        .send(denominationInput);
      expect(denomination.status).toBe(200);
      expect(denomination.body.denominationAssessment).toMatchObject({ denomination: 500 });
      const security = await request(app)
        .post('/analysis/security')
        .set('Authorization', auth)
        .set('X-Scan-Id', scanId)
        .send(securityInput);
      expect(security.status).toBe(200);
      const completed = await request(app)
        .post('/analysis/gemini-usage/complete')
        .set('Authorization', auth)
        .set('X-Scan-Id', scanId);
      expect(completed.body.summary).toEqual({
        scanId,
        denominationRequests,
        securityRequests: 1,
        retries: 0,
        totalGeminiRequests: denominationRequests + 1,
      });
      expect(usageLogs(scanId).map((entry) => entry.requestNumber)).toEqual(
        denominationRequests === 2 ? [1, 2, 3] : [1, 2],
      );
    }
    expect(fetcher).toHaveBeenCalledTimes(5);
  });
  it.each(['probe', 'generation'])(
    'counts a repeated %s as a retry; the other endpoint remains attempt zero',
    async (failedEndpoint) => {
      const scanId = 'retry-' + randomUUID();
      const fetcher =
        failedEndpoint === 'probe'
          ? vi
              .fn()
              .mockResolvedValueOnce(new Response('{}', { status: 503 }))
              .mockResolvedValueOnce(probe())
              .mockResolvedValueOnce(generated({ ok: true }))
          : vi
              .fn()
              .mockResolvedValueOnce(probe())
              .mockResolvedValueOnce(new Response('{}', { status: 503 }))
              .mockResolvedValueOnce(generated({ ok: true }));
      vi.stubGlobal('fetch', fetcher);
      expect(
        await runGeminiUsageScope('retry-user', scanId, () =>
          trackGeminiOperation(() => transport(scanId)),
        ),
      ).toEqual({ ok: true });
      expect(completeGeminiUsage('retry-user', scanId)).toEqual({
        scanId,
        denominationRequests: 0,
        securityRequests: 3,
        retries: 1,
        totalGeminiRequests: 3,
      });
      expect(usageLogs(scanId).map((entry) => entry.retryAttempt)).toEqual(
        failedEndpoint === 'probe' ? [0, 1, 0] : [0, 0, 1],
      );
      expect(fetcher).toHaveBeenCalledTimes(3);
    },
  );
  it('counts a temporary HTTP 503 generation followed by a timeout', async () => {
    const scanId = randomUUID();
    const timeout = new DOMException('private transport detail', 'TimeoutError');
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(probe())
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockRejectedValueOnce(timeout);
    vi.stubGlobal('fetch', fetcher);
    expect(
      await runGeminiUsageScope('physical-failure', scanId, () =>
        trackGeminiOperation(() => transport(scanId)),
      ),
    ).toBeNull();
    expect(completeGeminiUsage('physical-failure', scanId)).toEqual({
      scanId,
      denominationRequests: 0,
      securityRequests: 3,
      retries: 1,
      totalGeminiRequests: 3,
    });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(usageLogs(scanId).map((entry) => entry.retryAttempt)).toEqual([0, 0, 1]);
    expect(console.warn).toHaveBeenCalledWith(
      '[CurrencyAI Gemini] failure',
      expect.objectContaining({ category: 'GEMINI_TIMEOUT', retryCount: 1, httpStatus: null }),
    );
  });
  it('does not count a scheduled retry cancelled during backoff', async () => {
    const scanId = randomUUID();
    const controller = new AbortController();
    const fetcher = vi.fn().mockResolvedValueOnce(new Response('{}', { status: 503 }));
    vi.stubGlobal('fetch', fetcher);
    const pending = runGeminiUsageScope('cancel-user', scanId, () =>
      trackGeminiOperation(() => transport(scanId, controller.signal)),
    );
    await vi.waitFor(() =>
      expect(console.info).toHaveBeenCalledWith('[CurrencyAI Gemini] retry', expect.any(Object)),
    );
    controller.abort();
    expect(await pending).toBeNull();
    expect(completeGeminiUsage('cancel-user', scanId)).toMatchObject({
      totalGeminiRequests: 1,
      retries: 0,
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('prints completion once, after an outstanding generation settles', async () => {
    const scanId = randomUUID();
    const delayed = Promise.withResolvers<Response>();
    const fetcher = vi.fn().mockResolvedValueOnce(probe()).mockReturnValueOnce(delayed.promise);
    vi.stubGlobal('fetch', fetcher);
    const pending = runGeminiUsageScope('delayed-user', scanId, () =>
      trackGeminiOperation(() => transport(scanId)),
    );
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect(completeGeminiUsage('delayed-user', scanId)).toBeNull();
    expect(console.info).not.toHaveBeenCalledWith(
      '[CurrencyAI Gemini Usage Summary]',
      expect.any(Object),
    );
    delayed.resolve(generated({ ok: true }));
    await pending;
    completeGeminiUsage('delayed-user', scanId);
    completeGeminiUsage('delayed-user', scanId);
    expect(
      vi
        .mocked(console.info)
        .mock.calls.filter(([label]) => label === '[CurrencyAI Gemini Usage Summary]'),
    ).toHaveLength(1);
  });
  it('isolates concurrent users even when they supply the same scan ID', async () => {
    const app = createApp();
    const scanId = randomUUID();
    const authA = 'Bearer ' + accessToken(randomUUID());
    const authB = 'Bearer ' + accessToken(randomUUID());
    const fetcher = vi.fn(async (_url: string, init: RequestInit) =>
      init.method === 'POST' ? generated(visualOutput) : probe(),
    );
    vi.stubGlobal('fetch', fetcher);
    await Promise.all(
      [authA, authB].map((auth) =>
        request(app)
          .post('/analysis/security')
          .set('Authorization', auth)
          .set('X-Scan-Id', scanId)
          .send(securityInput),
      ),
    );
    const summaries = await Promise.all(
      [authA, authB].map((auth) =>
        request(app)
          .post('/analysis/gemini-usage/complete')
          .set('Authorization', auth)
          .set('X-Scan-Id', scanId),
      ),
    );
    expect(summaries.every((response) => response.status === 200)).toBe(true);
    expect(
      summaries.reduce((count, response) => count + response.body.summary.totalGeminiRequests, 0),
    ).toBe(fetcher.mock.calls.length);
    expect(summaries.every((response) => response.body.summary.totalGeminiRequests <= 2)).toBe(
      true,
    );
  });
  it('reports zero for rejected input, and requires authentication and a scan ID for completion', async () => {
    const app = createApp();
    const auth = 'Bearer ' + accessToken(randomUUID());
    const scanId = randomUUID();
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    expect(
      (
        await request(app)
          .post('/analysis/security')
          .set('Authorization', auth)
          .set('X-Scan-Id', scanId)
          .send({ ...securityInput, denomination: '2000' })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post('/analysis/gemini-usage/complete')
          .set('Authorization', auth)
          .set('X-Scan-Id', scanId)
      ).body.summary.totalGeminiRequests,
    ).toBe(0);
    expect((await request(app).post('/analysis/gemini-usage/complete')).status).toBe(401);
    expect(
      (await request(app).post('/analysis/gemini-usage/complete').set('Authorization', auth))
        .status,
    ).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('reports zero if Gemini is unconfigured or cancellation precedes the first fetch', async () => {
    const scanId = randomUUID();
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    env.GEMINI_API_KEY = undefined;
    expect(
      await runGeminiUsageScope('zero-user', scanId, () =>
        trackGeminiOperation(() => transport(scanId)),
      ),
    ).toBeNull();
    env.GEMINI_API_KEY = 'PRIVATE_TEST_KEY';
    const controller = new AbortController();
    controller.abort();
    expect(
      await runGeminiUsageScope('zero-user', scanId, () =>
        trackGeminiOperation(() => transport(scanId, controller.signal)),
      ),
    ).toBeNull();
    expect(completeGeminiUsage('zero-user', scanId)).toMatchObject({
      totalGeminiRequests: 0,
      retries: 0,
    });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
