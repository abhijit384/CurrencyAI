import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { accessToken } from './fixtures/accessToken.js';
import { env } from '../src/config/env.js';
import { createApp } from '../src/app/createApp.js';
import { classifyGeminiProviderFailure } from '../src/services/geminiFailure.js';
import { requestStructuredEvidence } from '../src/services/geminiStructuredEvidence.js';
import {
  completeGeminiUsage,
  runGeminiUsageScope,
  trackGeminiOperation,
} from '../src/services/geminiUsage.js';

const original = { key: env.GEMINI_API_KEY, model: env.GEMINI_MODEL, mode: env.NODE_ENV };
const image = '/9j/' + 'PRIVATEIMAGE'.repeat(30);
const providerError = (
  message: string,
  status = 'RESOURCE_EXHAUSTED',
  details: unknown[] = [],
) => ({
  error: { code: 503, status, message, details },
});
const violation = (quotaId: string, quotaValue = '50') => ({
  '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
  violations: [{ quotaId, quotaValue, subject: 'private-project' }],
});
const reason = (value: string, metadata = {}) => ({
  '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
  reason: value,
  metadata,
});
const quota = () =>
  providerError(
    'You exceeded your current quota. See https://ai.google.dev/gemini-api/docs/rate-limits.',
    'RESOURCE_EXHAUSTED',
    [
      violation('GenerateRequestsPerDayPerProjectPerModel-FreeTier'),
      { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '35s' },
    ],
  );
const probe = () =>
  new Response(JSON.stringify({ supportedGenerationMethods: ['generateContent'] }));
const generated = () =>
  new Response(
    JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"ok":true}' }] } }],
    }),
  );
const transport = (scanId: string, onFailure = vi.fn()) =>
  requestStructuredEvidence('test', {}, [image], {}, onFailure, { scanId, operation: 'security' });

beforeEach(() => {
  env.GEMINI_API_KEY = 'PRIVATE_TEST_KEY';
  env.GEMINI_MODEL = 'gemini-' + Date.now() + '.' + Math.floor(Math.random() * 1000000) + '-flash';
  env.NODE_ENV = 'development';
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => {
  env.GEMINI_API_KEY = original.key;
  env.GEMINI_MODEL = original.model;
  env.NODE_ENV = original.mode;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('provider quota evidence overrides HTTP status', () => {
  it.each([429, 503, 403])('does not retry daily quota exhaustion behind HTTP %i', (status) => {
    expect(classifyGeminiProviderFailure(status, quota())).toEqual({
      category: 'GEMINI_QUOTA_EXHAUSTED',
      retryable: false,
    });
  });
  it.each([
    providerError('Quota exhausted', 'UNAVAILABLE'),
    providerError('Quota has been exhausted', 'UNAVAILABLE'),
    providerError('Your daily request quota is exceeded'),
    providerError(
      'You exceeded your current quota. See https://ai.google.dev/gemini-api/docs/rate-limits.',
    ),
    providerError('Your prepay credit balance has been depleted', 'FAILED_PRECONDITION'),
    providerError('busy', 'UNAVAILABLE', [reason('QUOTA_EXHAUSTED')]),
    providerError('busy', 'UNAVAILABLE', [reason('QUOTA_EXCEEDED')]),
    providerError('busy', 'UNAVAILABLE', [
      reason('RATE_LIMIT_EXCEEDED', { quota_limit: 'RequestsPerDay', quota_limit_value: '50' }),
    ]),
    providerError('Rate limit exceeded', 'RESOURCE_EXHAUSTED', [
      violation('GenerateRequestsPerMinute', '0'),
    ]),
    providerError('Quota exceeded for metric: requests, limit: 0. Please retry in 35 seconds.'),
    providerError('Rate limit exceeded', 'RESOURCE_EXHAUSTED', [
      violation('RequestsPerMinute'),
      violation('RequestsPerDay'),
    ]),
  ])('marks explicit exhausted/zero/daily quota as permanent: %j', (payload) => {
    expect(classifyGeminiProviderFailure(503, payload)).toEqual({
      category: 'GEMINI_QUOTA_EXHAUSTED',
      retryable: false,
    });
  });
  it.each([
    providerError(
      'You exceeded your current quota. See https://ai.google.dev/gemini-api/docs/rate-limits.',
      'RESOURCE_EXHAUSTED',
      [violation('GenerateRequestsPerMinutePerProjectPerModel')],
    ),
    providerError('Tokens per minute exceeded'),
    providerError('Rate limit exceeded'),
    providerError('busy', 'UNAVAILABLE', [reason('RATE_LIMIT_EXCEEDED')]),
    providerError('Quota exceeded', 'RESOURCE_EXHAUSTED', [
      reason('QUOTA_EXCEEDED', { quota_limit: 'RequestsPerMinute' }),
    ]),
    providerError('Resource has been exhausted (e.g. check quota).'),
  ])('keeps short-term/unspecified rate limits distinct: %j', (payload) => {
    expect(classifyGeminiProviderFailure(503, payload)).toEqual({
      category: 'GEMINI_RATE_LIMITED',
      retryable: true,
    });
  });
  it.each([
    ['UNAVAILABLE', 'GEMINI_TEMPORARILY_UNAVAILABLE', true],
    ['DEADLINE_EXCEEDED', 'GEMINI_TIMEOUT', true],
    ['INVALID_ARGUMENT', 'GEMINI_REQUEST_VALIDATION_ERROR', false],
    ['PERMISSION_DENIED', 'GEMINI_AUTH_ERROR', false],
  ])('uses provider status %s before a generic HTTP 503', (status, category, retryable) => {
    expect(classifyGeminiProviderFailure(503, providerError('provider failure', status))).toEqual({
      category,
      retryable,
    });
  });
  it('does not infer exhausted quota from HTTP status or RetryInfo alone', () => {
    expect(classifyGeminiProviderFailure(429, {})).toEqual({
      category: 'GEMINI_RATE_LIMITED',
      retryable: true,
    });
    expect(
      classifyGeminiProviderFailure(
        503,
        providerError('The model is overloaded. Please try again later.', 'UNAVAILABLE'),
      ),
    ).toEqual({ category: 'GEMINI_TEMPORARILY_UNAVAILABLE', retryable: true });
  });
});

describe('quota transport, authenticated routes and actual usage', () => {
  it.each(['denomination', 'security'] as const)(
    'propagates %s quota without another generation and records zero retries',
    async (operation) => {
      const scanId = randomUUID();
      const auth = 'Bearer ' + accessToken(randomUUID());
      const app = createApp();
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
      const front = { imageBase64: image, width: 1800, height: 850 };
      const body =
        operation === 'security'
          ? { front, quality, ocr: null, denomination: '500', confidence: 0.95 }
          : {
              front,
              quality,
              ocr: null,
              predictions: [
                '10',
                '20',
                '50',
                '100',
                '200',
                '500',
                'UNSUPPORTED_2000',
                'OTHER_INVALID',
              ].map((className, index) => ({
                className,
                score: [0.08, 0.08, 0.08, 0.06, 0.06, 0.62, 0.01, 0.01][index],
              })),
            };
      const privatePayload = quota();
      privatePayload.error.message += ' PRIVATE_TEST_KEY ' + image;
      const fetcher = vi.fn();
      if (operation === 'denomination') fetcher.mockResolvedValueOnce(probe());
      fetcher.mockResolvedValueOnce(new Response(JSON.stringify(privatePayload), { status: 503 }));
      vi.stubGlobal('fetch', fetcher);
      const response = await request(app)
        .post('/analysis/' + operation)
        .set('Authorization', auth)
        .set('X-Scan-Id', scanId)
        .send(body);
      expect(response.status).toBe(503);
      expect(response.body).toMatchObject({
        code: 'GEMINI_QUOTA_EXHAUSTED',
        secondaryRetryHandled: true,
      });
      const requestCount = operation === 'denomination' ? 2 : 1;
      expect(fetcher).toHaveBeenCalledTimes(requestCount);
      expect(console.warn).toHaveBeenCalledWith(
        '[CurrencyAI Gemini]',
        expect.objectContaining({
          scanId,
          operation,
          category: 'GEMINI_QUOTA_EXHAUSTED',
          retryable: false,
          retryCount: 0,
        }),
      );
      const completion = await request(app)
        .post('/analysis/gemini-usage/complete')
        .set('Authorization', auth)
        .set('X-Scan-Id', scanId);
      const summary = {
        scanId,
        denominationRequests: operation === 'denomination' ? 2 : 0,
        securityRequests: operation === 'security' ? 1 : 0,
        retries: 0,
        totalGeminiRequests: requestCount,
      };
      expect(completion.body.summary).toEqual(summary);
      expect(console.info).toHaveBeenCalledWith('[CurrencyAI Gemini Usage Summary]', summary);
      expect(console.info).not.toHaveBeenCalledWith('[CurrencyAI Gemini] retry', expect.anything());
      expect(fetcher).toHaveBeenCalledTimes(requestCount); // Completion does not call Gemini.
      const safeData = JSON.stringify([
        vi.mocked(console.warn).mock.calls,
        vi.mocked(console.info).mock.calls,
        response.body,
      ]);
      expect(safeData).not.toContain('PRIVATE_TEST_KEY');
      expect(safeData).not.toContain(image);
      expect(safeData).not.toContain('private-project');
    },
  );
  it.each(['probe', 'warm-generation'] as const)(
    'stops after one actual request on %s quota exhaustion',
    async (stage) => {
      const fetcher = vi.fn();
      vi.stubGlobal('fetch', fetcher);
      if (stage === 'warm-generation') {
        fetcher.mockResolvedValueOnce(probe()).mockResolvedValueOnce(generated());
        expect(await transport('warmup')).toEqual({ ok: true });
        fetcher.mockClear();
      }
      fetcher.mockResolvedValueOnce(new Response(JSON.stringify(quota()), { status: 503 }));
      const scanId = randomUUID();
      const failure = vi.fn();
      expect(
        await runGeminiUsageScope('quota-user', scanId, () =>
          trackGeminiOperation(() => transport(scanId, failure)),
        ),
      ).toBeNull();
      expect(failure).toHaveBeenCalledWith('GEMINI_QUOTA_EXHAUSTED');
      expect(fetcher).toHaveBeenCalledOnce();
      expect(completeGeminiUsage('quota-user', scanId)).toEqual({
        scanId,
        denominationRequests: 0,
        securityRequests: 1,
        retries: 0,
        totalGeminiRequests: 1,
      });
    },
  );
  it('recognizes explicit quota in a plain-text 503 without logging its body', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(probe())
      .mockResolvedValueOnce(new Response('Quota exhausted: PRIVATE_TEST_KEY', { status: 503 }));
    vi.stubGlobal('fetch', fetcher);
    const failure = vi.fn();
    expect(await transport('plain-text', failure)).toBeNull();
    expect(failure).toHaveBeenCalledWith('GEMINI_QUOTA_EXHAUSTED');
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain('PRIVATE_TEST_KEY');
  });
  it('still retries a temporary provider 503 exactly once', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(probe())
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify(providerError('The service is temporarily overloaded.', 'UNAVAILABLE')),
          { status: 503 },
        ),
      )
      .mockResolvedValueOnce(generated());
    vi.stubGlobal('fetch', fetcher);
    expect(await transport('temporary')).toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(console.info).toHaveBeenCalledWith(
      '[CurrencyAI Gemini] retry',
      expect.objectContaining({ category: 'GEMINI_TEMPORARILY_UNAVAILABLE', retryCount: 1 }),
    );
  });
});
