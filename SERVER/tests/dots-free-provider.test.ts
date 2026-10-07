import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { readFileSync } from 'node:fs';
import { env } from '../src/config/env.js';
import {
  DOTS_FREE_MODEL,
  buildOpenRouterModelOptions,
} from '../src/services/aiProviders/openrouterModelOptions.js';
import { OpenRouterSecurityProvider } from '../src/services/aiProviders/openrouterProvider.js';
import {
  normalizeOpenRouterProbability,
  normalizeDenominationSecurityJson,
  normalizeOpenRouterSecurityJson,
} from '../src/services/geminiResponseBoundary.js';
import { denominationOutputSchema } from '../src/validators/denominationAssessment.js';
import { scanWebImage } from '../src/services/webScanService.js';
import { denominationInputSchema } from '../src/validators/denomination.js';
import { analyzeVisualSecurity } from '../src/services/visualSecurityService.js';

const saved = { ...env };
const front = { imageBase64: '/9j/' + 'A'.repeat(200), width: 1280, height: 600 };
const denomination = {
  denominationAssessment: {
    denomination: 500,
    confidence: 'HIGH',
    visibleNumeral: '500',
    evidence: ['Visible 500 numeral', 'Red Fort reverse design'],
  },
};
const wire = (content: unknown) =>
  new Response(
    JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(content) } }],
    }),
  );
beforeEach(() => {
  env.AI_SECURITY_PROVIDER = 'openrouter';
  env.OPENROUTER_MODEL = DOTS_FREE_MODEL;
  env.OPENROUTER_API_KEY = 'test-only-key';
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  Object.assign(env, saved);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('fixed free Dots transport and safety', () => {
  it('disables optional reasoning and restricts the routing price to zero', async () => {
    const f = vi.fn(async (_url: unknown, _init?: RequestInit) => wire(denomination));
    vi.stubGlobal('fetch', f);
    await new OpenRouterSecurityProvider().requestStructuredEvidence({
      prompt: 'unchanged',
      context: {},
      images: ['image'],
      responseJsonSchema: { type: 'object' },
    });
    expect(JSON.parse(String(f.mock.calls[0]?.[1]?.body))).toMatchObject({
      model: DOTS_FREE_MODEL,
      reasoning: { enabled: false },
      provider: { require_parameters: true, max_price: { prompt: 0, completion: 0 } },
      response_format: { type: 'json_schema', json_schema: { strict: true } },
    });
  });
  it('does not invent reasoning options for unrelated models', () => {
    expect(buildOpenRouterModelOptions('unrelated/example:free')).not.toHaveProperty('reasoning');
    expect(buildOpenRouterModelOptions('unrelated/example:free').provider.max_price).toEqual({
      prompt: 0,
      completion: 0,
    });
  });
  it('a missing explicit model cannot silently choose a paid model', async () => {
    env.OPENROUTER_MODEL = undefined;
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect(new OpenRouterSecurityProvider().configured).toBe(false);
    expect(
      await new OpenRouterSecurityProvider().requestStructuredEvidence({
        prompt: '',
        context: {},
        images: [],
        responseJsonSchema: null,
      }),
    ).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it.each([402, 429])('does not retry HTTP %i or fall back to a paid provider', async (status) => {
    const f = vi.fn(
      async (_url: unknown, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            error: {
              message: status === 429 ? 'Free endpoint capacity limit' : 'Insufficient credits',
            },
          }),
          { status },
        ),
    );
    vi.stubGlobal('fetch', f);
    expect(
      await new OpenRouterSecurityProvider().requestStructuredEvidence({
        prompt: '',
        context: {},
        images: [],
        responseJsonSchema: null,
      }),
    ).toBeNull();
    expect(f).toHaveBeenCalledOnce();
    expect(JSON.parse(String(f.mock.calls[0]?.[1]?.body)).model).toBe(DOTS_FREE_MODEL);
  });
  it('a timeout permits only the existing one bounded retry of the same free model', async () => {
    const f = vi.fn(async (_url: unknown, _init?: RequestInit) => {
      throw new DOMException('timed out', 'TimeoutError');
    });
    vi.stubGlobal('fetch', f);
    expect(
      await new OpenRouterSecurityProvider().requestStructuredEvidence({
        prompt: '',
        context: {},
        images: [],
        responseJsonSchema: null,
      }),
    ).toBeNull();
    expect(f).toHaveBeenCalledTimes(2);
    expect(
      f.mock.calls.every((c) => JSON.parse(String(c[1]?.body)).model === DOTS_FREE_MODEL),
    ).toBe(true);
  });
  it.each([429, 503])(
    'retains 500 and returns UNABLE_TO_VERIFY when dedicated security gets %i',
    async (status) => {
      const f = vi
        .fn()
        .mockResolvedValueOnce(wire(denomination))
        .mockImplementation(
          async () =>
            new Response(JSON.stringify({ error: { message: 'Temporarily unavailable' } }), {
              status,
            }),
        );
      vi.stubGlobal('fetch', f);
      expect(
        await scanWebImage(front, 'dots-outage-' + status, new AbortController().signal),
      ).toMatchObject({ denomination: 500, status: 'UNABLE_TO_VERIFY' });
      expect(f).toHaveBeenCalledTimes(status === 429 ? 2 : 3);
    },
  );
  it.each([
    ['UNSUPPORTED_2000', false],
    ['OTHER_INVALID', false],
    ['100', true],
  ])('local %s / unsupported OCR=%s cannot pass the cloud recovery gate', (top, unsupported) => {
    const classes = ['10', '20', '50', '100', '200', '500', 'UNSUPPORTED_2000', 'OTHER_INVALID'];
    const value = {
      front,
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
      predictions: classes.map((className) => ({ className, score: className === top ? 1 : 0 })),
      ocr: unsupported
        ? {
            rawText: '2000',
            detectedNumerals: ['2000'],
            denominationCandidate: null,
            confidenceOrNull: 1,
            unsupported2000Evidence: true,
          }
        : null,
    };
    expect(denominationInputSchema.safeParse(value).success).toBe(false);
  });
  it('provider 2000 evidence cannot normalize into a supported denomination', () => {
    const value = normalizeDenominationSecurityJson(
      { ...denomination, unsupported_2000: true },
      'openrouter',
    );
    expect(denominationOutputSchema.parse(value).denominationAssessment.denomination).toBe(2000);
  });
});
describe('unambiguous probability representation, strict validation retained', () => {
  it('captured rerun of the original failing image returns a strict numeric probability', () => {
    const fixture = JSON.parse(
      readFileSync(new URL('./fixtures/dots-live-confidence-20.json', import.meta.url), 'utf8'),
    );
    expect(fixture.capturedRerun.denomination).toBe(20);
    expect(z.number().min(0).max(1).parse(fixture.capturedRerun.confidence)).toBe(0.99);
  });
  it.each([
    [0.95, undefined, 0.95],
    ['0.95', undefined, 0.95],
    ['95%', undefined, 0.95],
    [95, 'PERCENT', 0.95],
    ['95', '0..100', 0.95],
    [1, undefined, 1],
    [0, undefined, 0],
  ])('normalizes %s with scale %s', (value, scale, expected) => {
    expect(normalizeOpenRouterProbability(value, scale)).toBe(expected);
  });
  it.each([95, 1.01, -0.1, null, '95', '101%', 'high', true, Number.NaN])(
    'rejects ambiguous or invalid confidence %s',
    (value) => {
      expect(
        z.number().min(0).max(1).safeParse(normalizeOpenRouterProbability(value)).success,
      ).toBe(false);
    },
  );
  it('keeps existing enum API confidence after probability normalization', () => {
    const value = {
      denominationAssessment: { ...denomination.denominationAssessment, confidence: '95%' },
    };
    expect(
      denominationOutputSchema.parse(normalizeDenominationSecurityJson(value, 'openrouter'))
        .denominationAssessment.confidence,
    ).toBe('HIGH');
    expect(
      denominationOutputSchema.safeParse(normalizeDenominationSecurityJson(value, 'gemini'))
        .success,
    ).toBe(false);
  });
  it('normalizes dedicated security confidence without accepting ambiguous numbers', () => {
    expect(normalizeOpenRouterSecurityJson({ confidence: '95%' })).toEqual({ confidence: 'HIGH' });
    expect(normalizeOpenRouterSecurityJson({ confidence: 95 })).toEqual({ confidence: 95 });
  });
  it.each([
    ['95%', true],
    [95, false],
  ])(
    'dedicated production service validates confidence %s without guessing',
    async (confidence, valid) => {
      const content = {
        denomination: 500,
        documentType: 'NORMAL_BANKNOTE',
        imageQuality: 'GOOD',
        confidence,
        securityAssessment: 'VISUALLY_CONSISTENT',
        observations: [
          { feature: 'layout', status: 'PRESENT', reason: 'Red Fort reverse design visible' },
        ],
        warnings: [],
        suspiciousObservations: [],
      };
      const f = vi.fn(async () => wire(content));
      vi.stubGlobal('fetch', f);
      const result = await analyzeVisualSecurity({
        front,
        denomination: '500',
        confidence: 0,
        ocr: null,
        quality: {
          acceptable: false,
          blurScore: null,
          brightness: 'unknown',
          contrast: 'unknown',
          glareDetected: false,
          multipleNotesLikely: false,
          noteCoverage: null,
          perspectiveAcceptable: null,
          reasonCodes: [],
        },
      });
      expect(result !== null).toBe(valid);
      if (valid) expect(result?.confidence).toBe('HIGH');
      expect(f).toHaveBeenCalledOnce();
    },
  );
});
