import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';
import { analyzeVisualSecurity } from '../src/services/visualSecurityService.js';
import {
  securityInputSchema,
  parseSecurityOutput,
  securityGenerationSchema,
} from '../src/validators/security.js';
import type { SpecimenEvidence } from '../src/services/specimenEvidence.js';
import { reliableSpecimenOCR } from '../src/services/specimenEvidence.js';
const original = { key: env.GEMINI_API_KEY, security: env.GEMINI_SECURITY_MODEL };
const make = (text = 'SPECIMEN', confidence = 0.96) => ({
  front: { imageBase64: '/9j/' + 'A'.repeat(200), width: 1280, height: 600 },
  denomination: '500',
  confidence: 0.95,
  ocr: {
    rawText: text,
    detectedNumerals: [],
    denominationCandidate: null,
    confidenceOrNull: null,
    unsupported2000Evidence: false,
    specimenEvidence: {
      reliability: (confidence >= 0.9 ? 'STRONG' : 'WEAK') as SpecimenEvidence['reliability'],
      markings: [text],
      readings: [{ marking: text, confidence }],
    },
  },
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
const value = (documentType = 'NORMAL_BANKNOTE', securityAssessment = 'VISUALLY_CONSISTENT') => ({
  documentType,
  denomination: 500,
  imageQuality: 'GOOD',
  securityAssessment,
  confidence: 'HIGH',
  observations: [
    { feature: 'layout', status: 'PRESENT', reason: 'Visible design matches the expected layout.' },
  ],
  suspiciousObservations: [],
  warnings: [],
});
const response = (v: unknown) =>
  new Response(
    JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(v) }] } }],
    }),
  );
beforeEach(() => {
  env.GEMINI_API_KEY = 'PRIVATE_TEST_KEY';
  env.GEMINI_SECURITY_MODEL = 'gemini-3.5-flash-lite';
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  env.GEMINI_API_KEY = original.key;
  env.GEMINI_SECURITY_MODEL = original.security;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe('backend specimen boundary and multimodal request', () => {
  it('reliable local specimen bypasses all Gemini requests and reports zero usage', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const timing = vi.fn();
    const result = await analyzeVisualSecurity(
      securityInputSchema.parse(make()),
      undefined,
      { scanId: 'specimen' },
      undefined,
      timing,
    );
    expect(result?.documentType).toBe('SPECIMEN_OR_SAMPLE');
    expect(result?.securityAssessment).toBe('UNABLE_TO_VERIFY');
    expect(fetcher).not.toHaveBeenCalled();
    expect(timing).toHaveBeenCalledWith(
      expect.objectContaining({ requestCount: 0, retryCount: 0 }),
    );
  });
  it('weak marking is passed as evidence in the single Flash-Lite request', async () => {
    const fetcher = vi.fn(async () => response(value()));
    vi.stubGlobal('fetch', fetcher);
    const result = await analyzeVisualSecurity(securityInputSchema.parse(make('SPECIMEN', 0.05)));
    expect(result?.documentType).toBe('NORMAL_BANKNOTE');
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('gemini-3.5-flash-lite:generateContent');
    const body = JSON.parse(init.body as string);
    expect(body.generationConfig.thinkingConfig.thinkingLevel).toBe('MINIMAL');
    expect(JSON.parse(body.contents[0].parts[0].text).specimenEvidence.reliability).toBe('WEAK');
    expect(body.contents[0].parts[1].inlineData.mimeType).toBe('image/jpeg');
  });
  it.each(['SPECIMEN_OR_SAMPLE', 'UNKNOWN'])(
    '%s cannot retain contradictory visually consistent output',
    async (type) => {
      const fetcher = vi.fn(async () => response(value(type)));
      vi.stubGlobal('fetch', fetcher);
      const result = await analyzeVisualSecurity(
        securityInputSchema.parse({ ...make(), ocr: null }),
      );
      expect(result?.documentType).toBe(type);
      expect(result?.securityAssessment).toBe('UNABLE_TO_VERIFY');
      expect(fetcher).toHaveBeenCalledOnce();
    },
  );
  it('the generation schema requires a document type and bounded evidence arrays', () => {
    expect(securityGenerationSchema.safeParse(value()).success).toBe(true);
    const { documentType: _, ...legacy } = value();
    expect(securityGenerationSchema.safeParse(legacy).success).toBe(false);
    expect(
      securityGenerationSchema.safeParse({ ...value(), warnings: ['a', 'b', 'c'] }).success,
    ).toBe(false);
    expect(parseSecurityOutput(value('SPECIMEN_OR_SAMPLE')).securityAssessment).toBe(
      'UNABLE_TO_VERIFY',
    );
  });
  it('a fabricated strong label or numeral confidence is not marking confidence', () => {
    const ocr = make('SPECIMEN', 0.1).ocr;
    ocr.specimenEvidence.reliability = 'STRONG';
    const numeralConfident = { ...ocr, confidenceOrNull: 0.99 };
    expect(reliableSpecimenOCR(numeralConfident)).toBe(false);
    expect(reliableSpecimenOCR({ ...ocr, rawText: 'RESERVE BANK OF INDIA 500' })).toBe(false);
  });
});

it('missing required document type fails safely in one request without retry', async () => {
  const incomplete = value();
  const { documentType: _, ...missing } = incomplete;
  const fetcher = vi.fn(async () => response(missing));
  vi.stubGlobal('fetch', fetcher);
  const failure = vi.fn();
  expect(
    await analyzeVisualSecurity(securityInputSchema.parse({ ...make(), ocr: null }), failure),
  ).toBeNull();
  expect(failure).toHaveBeenCalledWith('GEMINI_SCHEMA_ERROR');
  expect(fetcher).toHaveBeenCalledOnce();
});
it('production defaults preserve the existing model until Flash-Lite parity review', async () => {
  env.GEMINI_SECURITY_MODEL = undefined;
  const originalModel = env.GEMINI_MODEL;
  env.GEMINI_MODEL = 'gemini-3.5-flash';
  try {
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => response(value()));
    vi.stubGlobal('fetch', fetcher);
    await analyzeVisualSecurity(securityInputSchema.parse({ ...make(), ocr: null }));
    expect(fetcher).toHaveBeenCalledOnce();
    expect(String(fetcher.mock.calls[0]?.[0])).toContain('gemini-3.5-flash:generateContent');
  } finally {
    env.GEMINI_MODEL = originalModel;
  }
});

it('combined security cannot reuse missing document classification but keeps denomination evidence', async () => {
  const { analyzeDenominationEvidence } =
    await import('../src/services/denominationEvidenceService.js');
  const originalModel = env.GEMINI_MODEL;
  env.GEMINI_MODEL = 'gemini-denomination-specimen-boundary';
  try {
    const fetcher = vi.fn(async (url: string) =>
      url.endsWith(':generateContent')
        ? response({
            denominationAssessment: {
              denomination: 500,
              confidence: 'HIGH',
              visibleNumeral: '500',
              evidence: ['500 numeral visible', 'Five hundred rupees words visible'],
            },
            securityAssessment: {
              assessment: 'VISUALLY_CONSISTENT',
              confidence: 'HIGH',
              observations: ['Visible layout matches.'],
            },
          })
        : new Response(JSON.stringify({ supportedGenerationMethods: ['generateContent'] })),
    );
    vi.stubGlobal('fetch', fetcher);
    const input = securityInputSchema.parse({ ...make(), ocr: null });
    const output = await analyzeDenominationEvidence({
      front: input.front,
      quality: input.quality,
      ocr: null,
      predictions: ['10', '20', '50', '100', '200', '500', 'UNSUPPORTED_2000', 'OTHER_INVALID'].map(
        (className, index) => ({ className: className as '500', score: index === 5 ? 0.65 : 0.05 }),
      ),
    });
    expect(output?.denominationAssessment.denomination).toBe(500);
    expect(output?.securityAssessment).toBeUndefined();
    expect(fetcher).toHaveBeenCalledTimes(2);
  } finally {
    env.GEMINI_MODEL = originalModel;
  }
});

it.each(['gemini-3.5-flash', 'gemini-3.5-flash-lite'])(
  'unmarked suspicious banknotes retain SUSPICIOUS using %s',
  async (model) => {
    env.GEMINI_SECURITY_MODEL = model;
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) =>
      response({
        ...value('NORMAL_BANKNOTE', 'SUSPICIOUS'),
        suspiciousObservations: [
          'The note says Children Bank of India instead of Reserve Bank of India.',
        ],
      }),
    );
    vi.stubGlobal('fetch', fetcher);
    const result = await analyzeVisualSecurity(securityInputSchema.parse({ ...make(), ocr: null }));
    expect(result?.documentType).toBe('NORMAL_BANKNOTE');
    expect(result?.securityAssessment).toBe('SUSPICIOUS');
    expect(fetcher).toHaveBeenCalledOnce();
    const body = JSON.parse(fetcher.mock.calls[0]![1].body as string);
    expect(body.systemInstruction.parts[0].text).toContain(
      'NORMAL_BANKNOTE describes the document form',
    );
    expect(body.systemInstruction.parts[0].text).toContain('Quote the actual visible marking');
    expect(body.systemInstruction.parts[0].text).toContain('Visible CHILDREN BANK OF INDIA');
  },
);

it('combined denomination/security distinguishes suspicious design from specimen markings', async () => {
  const { analyzeDenominationEvidence } =
    await import('../src/services/denominationEvidenceService.js');
  const originalModel = env.GEMINI_MODEL;
  env.GEMINI_MODEL = 'gemini-combined-counterfeit-rule';
  try {
    const fetcher = vi.fn(async (url: string, _init: RequestInit) =>
      url.endsWith(':generateContent')
        ? response({
            denominationAssessment: {
              denomination: 500,
              confidence: 'HIGH',
              visibleNumeral: '500',
              evidence: ['Visible 500 numeral', 'Five hundred rupees words'],
            },
            securityAssessment: {
              documentType: 'NORMAL_BANKNOTE',
              assessment: 'SUSPICIOUS',
              confidence: 'HIGH',
              observations: [],
              suspiciousObservations: [
                'The note says Children Bank of India instead of Reserve Bank of India.',
              ],
            },
          })
        : new Response(JSON.stringify({ supportedGenerationMethods: ['generateContent'] })),
    );
    vi.stubGlobal('fetch', fetcher);
    const input = securityInputSchema.parse({ ...make(), ocr: null });
    const output = await analyzeDenominationEvidence({
      front: input.front,
      quality: input.quality,
      ocr: null,
      predictions: ['10', '20', '50', '100', '200', '500', 'UNSUPPORTED_2000', 'OTHER_INVALID'].map(
        (className, index) => ({ className: className as '500', score: index === 5 ? 0.65 : 0.05 }),
      ),
    });
    expect(output?.denominationAssessment.denomination).toBe(500);
    expect(output?.securityAssessment?.assessment).toBe('SUSPICIOUS');
    expect(output?.securityAssessment?.documentType).toBe('NORMAL_BANKNOTE');
    const call = fetcher.mock.calls.find(([url]) => url.endsWith(':generateContent'))!;
    expect(JSON.parse(call[1].body as string).systemInstruction.parts[0].text).toContain(
      'NORMAL_BANKNOTE describes the document form',
    );
  } finally {
    env.GEMINI_MODEL = originalModel;
  }
});
