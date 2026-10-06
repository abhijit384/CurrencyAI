import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { accessToken } from './fixtures/accessToken.js';
import { createApp } from '../src/app/createApp.js';
import { env } from '../src/config/env.js';
import {
  analyzeVisualSecurity,
  VISUAL_SECURITY_PROMPT,
  LEGACY_VISUAL_SECURITY_PROMPT,
} from '../src/services/visualSecurityService.js';
import { securityInputSchema } from '../src/validators/security.js';

const original = {
  key: env.GEMINI_API_KEY,
  model: env.GEMINI_MODEL,
  securityModel: env.GEMINI_SECURITY_MODEL,
  mode: env.NODE_ENV,
};
const image = '/9j/' + 'A'.repeat(200);
const input = (denomination = '500') => ({
  front: { imageBase64: image, width: 1280, height: 595, mimeType: 'image/jpeg' },
  denomination,
  confidence: 0.95,
  ocr: null,
  quality: {
    acceptable: true,
    blurScore: null,
    brightness: 'good',
    contrast: 'good',
    glareDetected: false,
    multipleNotesLikely: false,
    noteCoverage: null,
    perspectiveAcceptable: null,
    reasonCodes: [],
  },
});
const output = (denomination = 500, assessment = 'VISUALLY_CONSISTENT', imageQuality = 'GOOD') => ({
  documentType: 'NORMAL_BANKNOTE',
  denomination,
  imageQuality,
  securityAssessment: assessment,
  confidence: 'HIGH',
  observations:
    assessment === 'UNABLE_TO_VERIFY'
      ? []
      : [
          {
            feature: 'layout',
            status: assessment === 'SUSPICIOUS' ? 'ABSENT' : 'PRESENT',
            reason:
              assessment === 'SUSPICIOUS'
                ? 'Portrait and emblem placement conflict with the expected note design.'
                : 'Visible portrait and numeral placement match the expected note design.',
          },
        ],
  suspiciousObservations:
    assessment === 'SUSPICIOUS'
      ? ['Printed denomination text visibly conflicts with the expected layout.']
      : [],
  warnings:
    assessment === 'UNABLE_TO_VERIFY'
      ? ['Severe glare obscures the design.']
      : ['UV, magnetic ink and tactile properties cannot be examined in this photograph.'],
});
const generated = (value: unknown) =>
  new Response(
    JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(value) }] } }],
    }),
  );
beforeEach(() => {
  env.GEMINI_API_KEY = 'PRIVATE_TEST_KEY';
  env.GEMINI_MODEL = 'gemini-3.5-flash';
  env.GEMINI_SECURITY_MODEL = 'gemini-3.8-flash';
  env.NODE_ENV = 'development';
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  env.GEMINI_API_KEY = original.key;
  env.GEMINI_MODEL = original.model;
  env.GEMINI_SECURITY_MODEL = original.securityModel;
  env.NODE_ENV = original.mode;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('optimized authenticated visual-security pipeline', () => {
  it.each([
    ['10', 'VISUALLY_CONSISTENT', 'GOOD'],
    ['500', 'VISUALLY_CONSISTENT', 'GOOD'],
    ['500', 'SUSPICIOUS', 'GOOD'],
    ['500', 'UNABLE_TO_VERIFY', 'POOR'],
  ])(
    'preserves %s / %s / %s in one generation; physical-only limitations never force a downgrade',
    async (denomination, assessment, quality) => {
      const scanId = randomUUID();
      const app = createApp();
      const auth = 'Bearer ' + accessToken(randomUUID());
      const evidence = output(Number(denomination), assessment, quality);
      const fetcher = vi.fn(async (_url: string, _init: RequestInit) => generated(evidence));
      vi.stubGlobal('fetch', fetcher);
      const response = await request(app)
        .post('/analysis/security')
        .set('Authorization', auth)
        .set('X-Scan-Id', scanId)
        .send(input(denomination));
      expect(response.status).toBe(200);
      expect(response.body.evidence).toMatchObject(evidence);
      expect(response.body.securityTiming).toMatchObject({
        requestCount: 1,
        retryCount: 0,
        httpStatus: 200,
      });
      expect(response.body.securityTiming.geminiMs).toBeGreaterThanOrEqual(0);
      expect(fetcher).toHaveBeenCalledOnce();
      const [url, init] = fetcher.mock.calls[0]!;
      expect(url).toContain(':generateContent');
      expect(init.method).toBe('POST');
      const body = JSON.parse(init.body as string);
      const context = JSON.parse(body.contents[0].parts[0].text);
      expect(context.denomination).toBe(denomination);
      expect(context.confidence).toBeUndefined(); // Local confidence is not authenticity evidence.
      expect(context.ocr).toBeUndefined(); // No lengthy OCR re-identification task.
      expect(body.systemInstruction.parts[0].text).toBe(LEGACY_VISUAL_SECURITY_PROMPT);
      expect(body.generationConfig).toMatchObject({
        maxOutputTokens: 4096,
        thinkingConfig: { thinkingLevel: 'LOW' },
      });
      const schema = body.generationConfig.responseJsonSchema;
      expect(schema.properties.observations.maxItems).toBe(3);
      expect(schema.properties.suspiciousObservations.maxItems).toBe(3);
      expect(schema.properties.warnings.maxItems).toBe(2);
      expect(schema.properties.denominationEvidence).toBeUndefined();
      expect(console.info).toHaveBeenCalledWith(
        '[CurrencyAI Security Evidence]',
        expect.objectContaining({
          scanId,
          assessment,
          observations: evidence.observations,
          suspiciousObservations: evidence.suspiciousObservations,
          limitations: evidence.warnings,
        }),
      );
      const completed = await request(app)
        .post('/analysis/gemini-usage/complete')
        .set('Authorization', auth)
        .set('X-Scan-Id', scanId);
      expect(completed.body.summary).toEqual({
        scanId,
        denominationRequests: 0,
        securityRequests: 1,
        retries: 0,
        totalGeminiRequests: 1,
      });
      expect(fetcher).toHaveBeenCalledOnce();
      expect(console.info).not.toHaveBeenCalledWith('[CurrencyAI Gemini] retry', expect.anything());
    },
  );
  it('makes non-visible physical tests limitations and keeps genuine image/evidence obstruction inconclusive', () => {
    expect(VISUAL_SECURITY_PROMPT).toContain(
      'normal LIMITATIONS, not reasons by themselves to select UNABLE_TO_VERIFY',
    );
    expect(VISUAL_SECURITY_PROMPT).toContain('VISUALLY_CONSISTENT is allowed without those tests');
    expect(VISUAL_SECURITY_PROMPT).toContain('require clear visual evidence');
    expect(VISUAL_SECURITY_PROMPT).toContain('never fabricate evidence');
  });
  it('does not retry or rewrite a valid HTTP 200 UNABLE_TO_VERIFY result', async () => {
    const inconclusive = {
      ...output(500, 'UNABLE_TO_VERIFY'),
      warnings: ['The image has contradictory visible evidence that cannot be resolved.'],
    };
    const fetcher = vi.fn(async () => generated(inconclusive));
    vi.stubGlobal('fetch', fetcher);
    const result = await analyzeVisualSecurity(securityInputSchema.parse(input()));
    expect(result?.securityAssessment).toBe('UNABLE_TO_VERIFY');
    expect(result?.warnings).toEqual(inconclusive.warnings);
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it.each(['temporary', 'quota'] as const)(
    '%s failure has its correct actual request/retry count',
    async (kind) => {
      const scanId = randomUUID();
      const app = createApp();
      const auth = 'Bearer ' + accessToken(randomUUID());
      const payload = {
        error: {
          status: kind === 'quota' ? 'RESOURCE_EXHAUSTED' : 'UNAVAILABLE',
          message: kind === 'quota' ? 'Quota exhausted.' : 'The model is temporarily overloaded.',
        },
      };
      const fetcher = vi.fn(async () => new Response(JSON.stringify(payload), { status: 503 }));
      vi.stubGlobal('fetch', fetcher);
      const response = await request(app)
        .post('/analysis/security')
        .set('Authorization', auth)
        .set('X-Scan-Id', scanId)
        .send(input());
      const count = kind === 'quota' ? 1 : 2;
      expect(response.status).toBe(503);
      expect(response.body.code).toBe(
        kind === 'quota' ? 'GEMINI_QUOTA_EXHAUSTED' : 'GEMINI_TEMPORARILY_UNAVAILABLE',
      );
      expect(response.body.securityTiming).toMatchObject({
        requestCount: count,
        retryCount: count - 1,
      });
      expect(fetcher).toHaveBeenCalledTimes(count);
      const completion = await request(app)
        .post('/analysis/gemini-usage/complete')
        .set('Authorization', auth)
        .set('X-Scan-Id', scanId);
      expect(completion.body.summary).toMatchObject({
        denominationRequests: 0,
        securityRequests: count,
        retries: count - 1,
        totalGeminiRequests: count,
      });
    },
  );
  it('uses direct generation errors to detect a missing model without a probe or retry', async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ error: { status: 'NOT_FOUND', message: 'Model unavailable' } }),
          { status: 404 },
        ),
    );
    vi.stubGlobal('fetch', fetcher);
    const failure = vi.fn();
    expect(await analyzeVisualSecurity(securityInputSchema.parse(input()), failure)).toBeNull();
    expect(failure).toHaveBeenCalledWith('GEMINI_MODEL_ERROR');
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it.each(['development', 'production'] as const)(
    'logs full reasons safely in %s only',
    async (mode) => {
      env.NODE_ENV = mode;
      const evidence = { ...output(), warnings: ['PRIVATE_TEST_KEY', image] };
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => generated(evidence)),
      );
      expect(
        await analyzeVisualSecurity(securityInputSchema.parse(input()), undefined, {
          scanId: 'safe-evidence',
        }),
      ).not.toBeNull();
      const calls = vi.mocked(console.info).mock.calls;
      const evidenceLogs = calls.filter(([label]) => label === '[CurrencyAI Security Evidence]');
      expect(evidenceLogs).toHaveLength(mode === 'development' ? 1 : 0);
      expect(JSON.stringify(calls)).not.toContain('PRIVATE_TEST_KEY');
      expect(JSON.stringify(calls)).not.toContain(image);
      if (mode === 'development')
        expect(evidenceLogs[0]?.[1].limitations).toEqual(['[redacted]', '[redacted data]']);
    },
  );
  it('diagnostics callback failure cannot change accepted security evidence', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => generated(output())),
    );
    const result = await analyzeVisualSecurity(
      securityInputSchema.parse(input()),
      undefined,
      {},
      undefined,
      () => {
        throw new Error('diagnostics unavailable');
      },
    );
    expect(result?.securityAssessment).toBe('VISUALLY_CONSISTENT');
  });
});
