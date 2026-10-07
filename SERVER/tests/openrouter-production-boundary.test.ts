import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';
import { analyzeDenominationEvidence } from '../src/services/denominationEvidenceService.js';
import { scanWebImage } from '../src/services/webScanService.js';
import { runGeminiUsageScope, completeGeminiUsage } from '../src/services/geminiUsage.js';
import { denominationOutputSchema } from '../src/validators/denominationAssessment.js';
import { normalizeDenominationSecurityJson } from '../src/services/geminiResponseBoundary.js';
import { safeContentPreview } from '../src/services/aiSchemaDiagnostics.js';
const live = JSON.parse(
  readFileSync(
    new URL('./fixtures/openrouter-live-denomination-500.json', import.meta.url),
    'utf8',
  ),
);
const denomination = {
  denominationAssessment: {
    denomination: 500,
    detected: 500,
    confidence: 'HIGH',
    visibleNumeral: '500',
    evidence: ['Visible 500 numeral', 'Red Fort design visible'],
  },
};
const security = {
  denomination: 500,
  documentType: 'NORMAL_BANKNOTE',
  imageQuality: 'GOOD',
  securityAssessment: 'VISUALLY_CONSISTENT',
  confidence: 'HIGH',
  observations: [
    { feature: 'layout', status: 'PRESENT', reason: 'Red Fort reverse design visible' },
  ],
  warnings: [],
  suspiciousObservations: [],
};
const front = { imageBase64: '/9j/' + 'A'.repeat(200), width: 1280, height: 600 };
const quality = {
  acceptable: false,
  blurScore: null,
  brightness: 'unknown' as const,
  contrast: 'unknown' as const,
  glareDetected: false,
  multipleNotesLikely: false,
  noteCoverage: null,
  perspectiveAcceptable: null,
  reasonCodes: [],
};
const input = { front, predictions: [], ocr: null, quality };
const saved = { ...env };
beforeEach(() => {
  env.AI_SECURITY_PROVIDER = 'openrouter';
  env.OPENROUTER_MODEL = 'dots-studio/dots-3-note-preview:free';
  env.OPENROUTER_API_KEY = 'test-only-key';
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  Object.assign(env, saved);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
function response(content: unknown, finish_reason = 'stop') {
  return new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason }] }));
}
function fetchContent(content: unknown) {
  const fetcher = vi.fn(async () => response(content));
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}
describe('OpenRouter production boundary regressions', () => {
  it('null HTTP 200 envelope is a permanent parsing error, not a retryable network error', async () => {
    const f = vi.fn(async () => new Response('null'));
    vi.stubGlobal('fetch', f);
    const failure = vi.fn();
    expect(await analyzeDenominationEvidence(input, failure)).toBeNull();
    expect(failure).toHaveBeenCalledWith('GEMINI_INVALID_RESPONSE');
    expect(f).toHaveBeenCalledOnce();
  });
  it('captured live nested response already satisfies the unchanged canonical schema', async () => {
    expect(denominationOutputSchema.safeParse(live).success).toBe(true);
    const f = fetchContent(JSON.stringify(live));
    const result = await analyzeDenominationEvidence(input);
    expect(result?.denominationAssessment.denomination).toBe(500);
    expect(f).toHaveBeenCalledOnce();
  });
  it.each(['string', 'array', 'object', 'fenced', 'parsed'] as const)(
    'extracts %s before canonical service validation',
    async (shape) => {
      const json = JSON.stringify(denomination);
      const f = vi.fn(async () =>
        shape === 'parsed'
          ? new Response(
              JSON.stringify({
                choices: [{ message: { parsed: denomination }, finish_reason: 'stop' }],
              }),
            )
          : response(
              shape === 'string'
                ? json
                : shape === 'array'
                  ? [
                      { type: 'text', text: json.slice(0, 25) },
                      { type: 'text', text: json.slice(25) },
                    ]
                  : shape === 'fenced'
                    ? '```json\n' + json + '\n```'
                    : denomination,
            ),
      );
      vi.stubGlobal('fetch', f);
      expect((await analyzeDenominationEvidence(input))?.denominationAssessment.denomination).toBe(
        500,
      );
      expect(f).toHaveBeenCalledOnce();
    },
  );
  it('normalizes exact string denominations without altering evidence', async () => {
    const payload = structuredClone(denomination) as unknown as {
      denominationAssessment: Record<string, unknown>;
    };
    payload.denominationAssessment.denomination = '500';
    payload.denominationAssessment.detected = '500';
    fetchContent(JSON.stringify(payload));
    const result = await analyzeDenominationEvidence(input);
    expect(result?.denominationAssessment.denomination).toBe(500);
    expect(result?.denominationAssessment.evidence).toEqual(
      denomination.denominationAssessment.evidence,
    );
  });
  it('normalizes explicitly declared 95 percent only', async () => {
    const payload = {
      denominationAssessment: {
        ...denomination.denominationAssessment,
        confidence: 95,
        confidenceScale: 'PERCENT',
      },
    };
    fetchContent(JSON.stringify(payload));
    expect((await analyzeDenominationEvidence(input))?.denominationAssessment.confidence).toBe(
      'HIGH',
    );
  });
  it.each([
    ['missing confidence', { confidence: undefined }],
    ['wrong enum', { confidence: 'CERTAIN' }],
    ['unmarked percentage', { confidence: 95 }],
    ['missing evidence', { evidence: undefined }],
    ['ambiguous numeral', { denomination: '500 rupees' }],
    ['contradictory aliases', { detected: 100 }],
  ] as const)('HTTP 200 %s fails without retry or fabricated evidence', async (_label, patch) => {
    const f = fetchContent(
      JSON.stringify({
        denominationAssessment: { ...denomination.denominationAssessment, ...patch },
      }),
    );
    const failure = vi.fn();
    expect(
      await analyzeDenominationEvidence(input, failure, { scanId: 'invalid-schema' }),
    ).toBeNull();
    expect(failure).toHaveBeenCalledWith('GEMINI_SCHEMA_ERROR');
    expect(f).toHaveBeenCalledOnce();
    expect(console.warn).toHaveBeenCalledWith(
      '[CurrencyAI AI Provider] schema-failure',
      expect.objectContaining({
        scanId: 'invalid-schema',
        category: 'AI_SCHEMA_ERROR',
        httpStatus: 200,
        zodIssues: expect.any(Array),
      }),
    );
  });
  it('unmarked 95 produces exact confidence issue and bounded numeric preview', async () => {
    fetchContent(
      JSON.stringify({
        denominationAssessment: { ...denomination.denominationAssessment, confidence: 95 },
      }),
    );
    await analyzeDenominationEvidence(input);
    expect(console.warn).toHaveBeenCalledWith(
      '[CurrencyAI AI Provider] schema-failure',
      expect.objectContaining({
        responseShape: 'choices[0].message.content:string',
        zodIssues: expect.arrayContaining([
          expect.objectContaining({
            path: ['denominationAssessment', 'confidence'],
            code: 'invalid_value',
            receivedPreview: 95,
          }),
        ]),
      }),
    );
  });
  it('null/background remains unresolved and does not trigger security', async () => {
    const f = fetchContent(
      JSON.stringify({
        currency_detected: false,
        denomination: null,
        confidence: 'LOW',
        visibleNumeral: null,
        evidence: ['No banknote visible'],
      }),
    );
    const result = await scanWebImage(front, 'background', new AbortController().signal);
    expect(result.denomination).toBeNull();
    expect(result.status).toBe('UNABLE_TO_VERIFY');
    expect(f).toHaveBeenCalledOnce();
  });
  it('2000 remains unsupported with null final denomination and no security request', async () => {
    const f = fetchContent(
      JSON.stringify({
        denominationAssessment: {
          denomination: 2000,
          detected: 2000,
          confidence: 'HIGH',
          visibleNumeral: '2000',
          evidence: ['Visible 2000 numeral', 'Two thousand words'],
        },
      }),
    );
    const result = await scanWebImage(front, 'unsupported', new AbortController().signal);
    expect(result.status).toBe('INVALID');
    expect(result.denomination).toBeNull();
    expect(f).toHaveBeenCalledOnce();
  });
  it('string 2000 with LOW confidence still rejects before security', async () => {
    const f = fetchContent(
      JSON.stringify({
        denominationAssessment: {
          denomination: '2000',
          confidence: 'LOW',
          visibleNumeral: '2000',
          evidence: ['Visible 2000 numeral'],
        },
      }),
    );
    const result = await scanWebImage(front, 'unsupported-string', new AbortController().signal);
    expect(result).toMatchObject({ denomination: null, status: 'INVALID', unsupported_2000: true });
    expect(f).toHaveBeenCalledOnce();
  });
  it('explicit 2000 alias beats a conflicting supported suggestion', () => {
    const value = normalizeDenominationSecurityJson(
      { denominationAssessment: { ...denomination.denominationAssessment, detected: '2000' } },
      'openrouter',
    ) as typeof denomination;
    expect(value.denominationAssessment.denomination).toBe(2000);
    expect(value.denominationAssessment.detected).toBe(2000);
    expect(value.denominationAssessment.visibleNumeral).toBe('2000');
  });
  it('explicit unsupported marker cannot normalize 2000 to 500', () => {
    const value = normalizeDenominationSecurityJson(
      { ...denomination, unsupported_2000: true },
      'openrouter',
    ) as typeof denomination;
    expect(value.denominationAssessment.denomination).toBe(2000);
    expect(value.denominationAssessment.detected).toBe(2000);
  });
  it.each(['length', 'content_filter'])(
    'rejects %s completion even when extracted JSON would parse',
    async (finish) => {
      const f = vi.fn(async () => response(JSON.stringify(denomination), finish));
      vi.stubGlobal('fetch', f);
      expect(await analyzeDenominationEvidence(input)).toBeNull();
      expect(f).toHaveBeenCalledOnce();
    },
  );
  it('schema-invalid HTTP 200 does not erase already identified denomination during security failure', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(response(JSON.stringify(denomination)))
      .mockResolvedValueOnce(response(JSON.stringify({ ...security, imageQuality: 'INVALID' })));
    vi.stubGlobal('fetch', f);
    const result = await scanWebImage(
      front,
      'security-schema-invalid',
      new AbortController().signal,
    );
    expect(result.denomination).toBe(500);
    expect(result.status).toBe('UNABLE_TO_VERIFY');
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('real service sequence reaches dedicated security with counters 1/1', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(response(JSON.stringify(denomination)))
      .mockResolvedValueOnce(response(JSON.stringify(security)));
    vi.stubGlobal('fetch', f);
    const result = await runGeminiUsageScope('test-user', 'full-service-flow', () =>
      scanWebImage(front, 'full-service-flow', new AbortController().signal),
    );
    expect(result.denomination).toBe(500);
    expect(result.status).toBe('REAL');
    expect(completeGeminiUsage('test-user', 'full-service-flow')).toMatchObject({
      denominationRequests: 1,
      securityRequests: 1,
      retries: 0,
      totalGeminiRequests: 2,
    });
    const bodies = f.mock.calls.map((call) => JSON.parse(String(call[1]?.body)));
    expect(bodies[0].response_format.json_schema.name).toBe('denomination_evidence');
    expect(bodies[1].response_format.json_schema.name).toBe('security_evidence');
    expect(
      bodies.every(
        (body) =>
          body.provider.require_parameters === true &&
          body.reasoning.enabled === false &&
          body.provider.max_price.prompt === 0 &&
          body.response_format.json_schema.strict === true,
      ),
    ).toBe(true);
  });
  it('combined valid security avoids a redundant request', async () => {
    const f = fetchContent(JSON.stringify(live));
    const result = await scanWebImage(front, 'combined-valid', new AbortController().signal);
    expect(result.denomination).toBe(500);
    expect(result.status).toBe('REAL');
    expect(f).toHaveBeenCalledOnce();
  });
  it('diagnostics exclude arbitrary strings, keys, numeric secrets and image payloads', () => {
    const preview = safeContentPreview({
      denomination: 500,
      confidence: 95,
      evidence: ['Bearer secret-value', '/9j/' + 'A'.repeat(1000), 'otp 123456'],
      GEMINI_API_KEY: 'private-key',
      DATABASE_URL: 'private-url',
      reason: 'password-value',
      visibleNumeral: '123456',
    });
    expect(preview).toContain('500');
    expect(preview).toContain('95');
    for (const secret of [
      'secret-value',
      '/9j/',
      '123456',
      'private-key',
      'private-url',
      'password-value',
    ])
      expect(preview).not.toContain(secret);
  });
  it('production mode never emits content previews even with diagnostic flag', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('CURRENCYAI_SCHEMA_DIAGNOSTICS', '1');
    fetchContent(JSON.stringify(live));
    await analyzeDenominationEvidence(input);
    for (const call of vi.mocked(console.info).mock.calls)
      expect(JSON.stringify(call)).not.toContain('contentPreview');
  });
});
