import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { env, getActiveSecurityProvider, getActiveSecurityModel } from '../src/config/env.js';
import { OpenRouterSecurityProvider } from '../src/services/aiProviders/openrouterProvider.js';
import { CompositeSecurityVisionProvider } from '../src/services/aiProviders/securityVisionProvider.js';
import { parseSecurityOutput } from '../src/validators/security.js';
import { denominationOutputSchema } from '../src/validators/denominationAssessment.js';
import {
  normalizeDenominationSecurityJson,
  parseGeminiJson,
} from '../src/services/geminiResponseBoundary.js';
import { scanWebImage } from '../src/services/webScanService.js';
import * as denominationModule from '../src/services/denominationEvidenceService.js';
import * as visualModule from '../src/services/visualSecurityService.js';

describe('AI Security Provider Layer', () => {
  const saved = { ...env };

  beforeEach(() => {
    env.OPENROUTER_MODEL = 'dots-studio/dots-3-note-preview:free';
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    Object.assign(env, saved);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('Provider Selection', () => {
    it('selects OpenRouter when AI_SECURITY_PROVIDER is openrouter', () => {
      env.AI_SECURITY_PROVIDER = 'openrouter';
      env.OPENROUTER_API_KEY = 'test-openrouter-key';
      env.OPENROUTER_MODEL = 'google/gemini-3.6-flash';
      expect(getActiveSecurityProvider()).toBe('openrouter');
      expect(getActiveSecurityModel()).toBe('google/gemini-3.6-flash');
    });

    it('selects Gemini when AI_SECURITY_PROVIDER is gemini', () => {
      env.AI_SECURITY_PROVIDER = 'gemini';
      env.GEMINI_API_KEY = 'test-gemini-key';
      env.GEMINI_MODEL = 'gemini-3.6-flash';
      expect(getActiveSecurityProvider()).toBe('gemini');
      expect(getActiveSecurityModel()).toBe('gemini-3.6-flash');
    });

    it('defaults to gemini in test environment when AI_SECURITY_PROVIDER is not set', () => {
      env.AI_SECURITY_PROVIDER = undefined;
      expect(getActiveSecurityProvider()).toBe('gemini');
    });
  });

  describe('OpenRouter Request and Structured Output Configuration', () => {
    it('sends correct headers, body format, and structured json_schema', async () => {
      env.OPENROUTER_API_KEY = 'test-or-key';
      env.OPENROUTER_MODEL = 'google/gemini-3.6-flash';

      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                documentType: 'NORMAL_BANKNOTE',
                denomination: 100,
                imageQuality: 'GOOD',
                securityAssessment: 'VISUALLY_CONSISTENT',
                confidence: 'HIGH',
                observations: [
                  { feature: 'layout', status: 'PRESENT', reason: 'Standard layout verified' },
                ],
                warnings: [],
              }),
            },
          },
        ],
      };

      const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(init?.body as string);
        expect(body.model).toBe('google/gemini-3.6-flash');
        expect(body.messages[0].role).toBe('system');
        expect(body.messages[1].role).toBe('user');
        expect(body.response_format.type).toBe('json_schema');
        expect(body.response_format.json_schema.schema).toEqual({ type: 'object' });
        return new Response(JSON.stringify(mockResponse), { status: 200 });
      });
      vi.stubGlobal('fetch', fetcher);

      const provider = new OpenRouterSecurityProvider();
      const result = await provider.requestStructuredEvidence({
        prompt: 'System prompt',
        context: { denomination: '100' },
        images: ['base64image'],
        responseJsonSchema: { type: 'object' },
      });

      expect(fetcher).toHaveBeenCalledOnce();
      const headers = fetcher.mock.calls[0]?.[1]?.headers as Record<string, string>;
      expect(headers['Authorization']).toBe('Bearer test-or-key');
      expect(headers['HTTP-Referer']).toBe('https://currency-ai-six.vercel.app');
      expect(headers['X-Title']).toBe('CurrencyAI');

      expect(result).toMatchObject({
        documentType: 'NORMAL_BANKNOTE',
        denomination: 100,
        securityAssessment: 'VISUALLY_CONSISTENT',
      });
    });

    it('handles markdown fenced JSON responses seamlessly', async () => {
      env.OPENROUTER_API_KEY = 'test-or-key';
      const mockResponse = {
        choices: [
          {
            message: {
              content: '```json\n{"status":"ok","fenced":true}\n```',
            },
          },
        ],
      };
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(JSON.stringify(mockResponse))),
      );

      const provider = new OpenRouterSecurityProvider();
      const result = await provider.requestStructuredEvidence({
        prompt: 'test',
        context: {},
        images: [],
        responseJsonSchema: {},
      });
      expect(result).toEqual({ status: 'ok', fenced: true });
    });

    it('extracts content when returned as an array of parts in choices', async () => {
      env.OPENROUTER_API_KEY = 'test-or-key';
      const mockResponse = {
        choices: [
          {
            message: {
              content: [
                { type: 'text', text: '{"part":1,' },
                { type: 'text', text: '"complete":true}' },
              ],
            },
          },
        ],
      };
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(JSON.stringify(mockResponse))),
      );

      const provider = new OpenRouterSecurityProvider();
      const result = await provider.requestStructuredEvidence({
        prompt: 'test',
        context: {},
        images: [],
        responseJsonSchema: {},
      });
      expect(result).toEqual({ part: 1, complete: true });
    });
  });

  describe('Transient Fallback', () => {
    it('never switches from selected OpenRouter to Gemini on transient 503 error', async () => {
      env.AI_SECURITY_PROVIDER = 'openrouter';
      env.OPENROUTER_API_KEY = 'test-or-key';
      env.GEMINI_API_KEY = 'test-gemini-key';
      env.GEMINI_MODEL = 'gemini-3.6-flash';

      const composite = new CompositeSecurityVisionProvider();

      const fetcher = vi.fn().mockImplementation((url: string) => {
        if (url.includes('openrouter.ai')) {
          return new Response(JSON.stringify({ error: { message: 'Service Unavailable' } }), {
            status: 503,
          });
        }
        if (url.includes('generativelanguage.googleapis.com')) {
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  finishReason: 'STOP',
                  content: { parts: [{ text: '{"fallbackSuccess":true}' }] },
                },
              ],
            }),
            { status: 200 },
          );
        }
        return new Response('Not found', { status: 404 });
      });
      vi.stubGlobal('fetch', fetcher);

      const result = await composite.requestStructuredEvidence({
        prompt: 'test',
        context: {},
        images: ['img'],
        responseJsonSchema: {},
      });

      expect(result).toBeNull();
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(fetcher.mock.calls.every((call) => String(call[0]).includes('openrouter.ai'))).toBe(
        true,
      );
    });

    it('does not fall back on permanent 400 client error', async () => {
      env.AI_SECURITY_PROVIDER = 'openrouter';
      env.OPENROUTER_API_KEY = 'test-or-key';
      env.GEMINI_API_KEY = 'test-gemini-key';
      env.GEMINI_MODEL = 'gemini-3.6-flash';

      const composite = new CompositeSecurityVisionProvider();

      const fetcher = vi.fn(async (url: string) => {
        if (url.includes('openrouter.ai')) {
          return new Response(JSON.stringify({ error: { message: 'Bad request' } }), {
            status: 400,
          });
        }
        return new Response('{}', { status: 200 });
      });
      vi.stubGlobal('fetch', fetcher);

      const result = await composite.requestStructuredEvidence({
        prompt: 'test',
        context: {},
        images: [],
        responseJsonSchema: {},
      });

      expect(result).toBeNull();
      // Permanent errors make one request, with no format or provider fallback.
      expect(fetcher).toHaveBeenCalledOnce();
      expect(
        fetcher.mock.calls.every((call) => (call[0] as string).includes('openrouter.ai')),
      ).toBe(true);
    });
  });

  describe('Timeout and Malformed Response Handling', () => {
    it('handles timeout gracefully without unhandled promise rejection', async () => {
      env.OPENROUTER_API_KEY = 'test-or-key';
      const provider = new OpenRouterSecurityProvider();

      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new DOMException('Request timed out', 'TimeoutError');
        }),
      );

      let failureCategory = '';
      const result = await provider.requestStructuredEvidence({
        prompt: 'test',
        context: {},
        images: [],
        responseJsonSchema: {},
        onFailure: (cat) => {
          failureCategory = cat;
        },
      });

      expect(result).toBeNull();
      expect(failureCategory).toBe('GEMINI_TIMEOUT');
    });

    it('handles malformed provider JSON safely', async () => {
      env.OPENROUTER_API_KEY = 'test-or-key';
      const provider = new OpenRouterSecurityProvider();

      vi.stubGlobal(
        'fetch',
        vi.fn(
          async () =>
            new Response(
              JSON.stringify({
                choices: [{ message: { content: 'this is not valid json {,' } }],
              }),
            ),
        ),
      );

      let failureCategory = '';
      const result = await provider.requestStructuredEvidence({
        prompt: 'test',
        context: {},
        images: [],
        responseJsonSchema: {},
        onFailure: (cat) => {
          failureCategory = cat;
        },
      });

      expect(result).toBeNull();
      expect(failureCategory).toBe('GEMINI_INVALID_RESPONSE');
    });
  });

  describe('Comprehensive Schema Normalization & Regression Cases (Step 11)', () => {
    it('Case 1: normalizes perfect canonical nested JSON', () => {
      const raw = {
        denominationAssessment: {
          denomination: 500,
          detected: 500,
          confidence: 'HIGH',
          visibleNumeral: '500',
          evidence: ['Numeral 500 observed', 'Red Fort observed'],
        },
      };
      const normalized = normalizeDenominationSecurityJson(raw, 'openrouter');
      const parsed = denominationOutputSchema.safeParse(normalized);
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.denominationAssessment.denomination).toBe(500);
        expect(parsed.data.denominationAssessment.confidence).toBe('HIGH');
      }
    });

    it('Case 2: normalizes denomination string instead of number ("500" -> 500)', () => {
      const raw = {
        denominationAssessment: {
          denomination: '500',
          detected: '500',
          confidence: 'HIGH',
          visibleNumeral: '500',
          evidence: ['Clear 500 watermark'],
        },
      };
      const normalized = normalizeDenominationSecurityJson(raw, 'openrouter');
      const parsed = denominationOutputSchema.safeParse(normalized);
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.denominationAssessment.denomination).toBe(500);
      }
    });

    it('Case 3: normalizes confidence 0.95 -> "HIGH"', () => {
      const raw = {
        denominationAssessment: {
          denomination: 100,
          confidence: 0.95,
          evidence: ['Observation 1'],
        },
      };
      const normalized = normalizeDenominationSecurityJson(raw, 'openrouter');
      const parsed = denominationOutputSchema.safeParse(normalized);
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.denominationAssessment.confidence).toBe('HIGH');
      }
    });

    it('Case 4: normalizes confidence 95 only with explicit percentage scale', () => {
      const raw = {
        denominationAssessment: {
          denomination: 50,
          confidence: 95,
          confidenceScale: 'PERCENT',
          evidence: ['Observation 1'],
        },
      };
      const normalized = normalizeDenominationSecurityJson(raw, 'openrouter');
      const parsed = denominationOutputSchema.safeParse(normalized);
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.denominationAssessment.confidence).toBe('HIGH');
      }
    });

    it('Case 5: normalizes null denomination', () => {
      const raw = {
        denominationAssessment: {
          denomination: null,
          detected: null,
          confidence: 'LOW',
          visibleNumeral: null,
          evidence: ['No denomination discernible'],
        },
      };
      const normalized = normalizeDenominationSecurityJson(raw, 'openrouter');
      const parsed = denominationOutputSchema.safeParse(normalized);
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.denominationAssessment.denomination).toBeNull();
      }
    });

    it('Case 6: strictly enforces ₹2000 rejection (never converted to 10..500)', () => {
      const raw = {
        denomination: 2000,
        detected: 2000,
        confidence: 'HIGH',
        visibleNumeral: '2000',
        evidence: ['Visible 2000 numeral'],
      };
      const normalized = normalizeDenominationSecurityJson(raw, 'openrouter') as any;
      expect(normalized.denominationAssessment.denomination).toBe(2000);
      expect(normalized.denominationAssessment.detected).toBe(2000);
      expect(normalized.denominationAssessment.visibleNumeral).toBe('2000');

      const parsed = denominationOutputSchema.safeParse(normalized);
      expect(parsed.success).toBe(true);
    });

    it('Case 7: normalizes Background (currency_detected: false, denomination: null)', () => {
      const raw = {
        currency_detected: false,
        denomination: null,
        confidence: 'LOW',
        evidence: ['No currency note visible'],
      };
      const normalized = normalizeDenominationSecurityJson(raw, 'openrouter');
      const parsed = denominationOutputSchema.safeParse(normalized);
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.denominationAssessment.denomination).toBeNull();
      }
    });

    it('Case 8: parseGeminiJson handles malformed and wrapped json safely', () => {
      expect(() => parseGeminiJson('invalid { json')).toThrow();
      expect(parseGeminiJson('  {"ok":true}  ')).toEqual({ ok: true });
      expect(() => parseGeminiJson('Here is the json:\n```json\n{"ok":true}\n```')).toThrow();
      expect(parseGeminiJson({ preParsed: true })).toEqual({ preParsed: true });
    });

    it('Case 9: strips markdown fences cleanly', () => {
      const jsonStr =
        '```json\n{"denomination": 200, "confidence": "HIGH", "evidence": ["Visible 200 numeral"]}\n```';
      const parsed = parseGeminiJson(jsonStr);
      const normalized = normalizeDenominationSecurityJson(parsed, 'openrouter');
      expect(denominationOutputSchema.safeParse(normalized).success).toBe(true);
    });

    it('Case 10 & 11: rejects missing evidence and wrong enums', () => {
      const raw = {
        denomination: 20,
        confidence: 'high', // lowercase enum
        // missing evidence
      };
      const normalized = normalizeDenominationSecurityJson(raw, 'openrouter');
      const parsed = denominationOutputSchema.safeParse(normalized);
      expect(parsed.success).toBe(false);
      if (parsed.success) {
        expect(parsed.data.denominationAssessment.confidence).toBe('HIGH');
        expect(parsed.data.denominationAssessment.evidence?.length).toBeGreaterThan(0);
      }
    });

    it('Case 12: rejects unexpected properties rather than discarding them', () => {
      const raw = {
        denomination: 500,
        confidence: 'HIGH',
        evidence: ['Visible 500 numeral.'],
        extraUnrecognizedField: 'danger',
      };
      expect(
        denominationOutputSchema.safeParse(normalizeDenominationSecurityJson(raw, 'openrouter'))
          .success,
      ).toBe(false);
    });

    it('Case 16: synthetic flat OpenRouter representation with explicit evidence', () => {
      // Synthetic fixture: the original Render response was not supplied/captured.
      const productionFailurePayload = {
        denomination: 500,
        confidence: 'HIGH',
        documentType: 'NORMAL_BANKNOTE',
        securityAssessment: {
          status: 'VISUALLY_CONSISTENT',
          suspiciousObservations: [],
          assessmentLimitations: [
            'Banknote is oriented upside down in the image frame',
            'Only a portion of the reverse side is captured in view',
          ],
        },
        visibleObservations: [
          'Numeral ₹500 is visible near the border',
          'Red Fort motif with text लाल किला RED FORT is present',
          'Language panel displaying denomination in multiple languages is visible',
        ],
      };

      const normalized = normalizeDenominationSecurityJson(productionFailurePayload, 'openrouter');
      const parsed = denominationOutputSchema.safeParse(normalized);

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.denominationAssessment.denomination).toBe(500);
        expect(parsed.data.denominationAssessment.confidence).toBe('HIGH');
        expect(parsed.data.denominationAssessment.visibleNumeral).toBeUndefined();
        expect(parsed.data.denominationAssessment.evidence).toHaveLength(3);
        expect(parsed.data.securityAssessment?.assessment).toBe('VISUALLY_CONSISTENT');
        expect(parsed.data.securityAssessment?.documentType).toBe('NORMAL_BANKNOTE');
        expect(parsed.data.securityAssessment?.limitations).toHaveLength(2);
      }
    });

    it('Case 15: valid denomination analysis proceeds cleanly to security stage in web scan', async () => {
      env.AI_SECURITY_PROVIDER = 'openrouter';
      env.OPENROUTER_API_KEY = 'test-key';

      // Stage 1 mock: returns valid denomination evidence
      vi.spyOn(denominationModule, 'analyzeDenominationEvidence').mockResolvedValueOnce({
        denominationAssessment: {
          denomination: 500,
          detected: 500,
          confidence: 'HIGH',
          visibleNumeral: '500',
          evidence: ['Numeral 500 observed', 'Red Fort reverse observed'],
        },
      } as any);

      // Stage 2 mock: visual security is called and returns consistent
      const visualSpy = vi.spyOn(visualModule, 'analyzeVisualSecurity').mockResolvedValueOnce({
        denomination: 500,
        documentType: 'NORMAL_BANKNOTE',
        imageQuality: 'GOOD',
        securityAssessment: 'VISUALLY_CONSISTENT',
        confidence: 'HIGH',
        observations: [{ feature: 'layout', status: 'PRESENT', reason: 'Layout matches 500' }],
        warnings: [],
      } as any);

      const res = await scanWebImage(
        { imageBase64: 'fake-image', width: 500, height: 250 },
        'scan-full-flow',
        new AbortController().signal,
      );

      expect(res.denomination).toBe(500);
      expect(res.status).toBe('REAL');
      expect(visualSpy).toHaveBeenCalledOnce();
      expect(visualSpy.mock.calls[0]?.[0]?.denomination).toBe('500');
    });
  });

  describe('Safety: ₹2000 Protection and Cloud AI Failure', () => {
    it('strictly marks ₹2000 as INVALID and unsupported in Web scan', async () => {
      vi.spyOn(denominationModule, 'analyzeDenominationEvidence').mockResolvedValueOnce({
        denominationAssessment: {
          denomination: 2000,
          detected: 2000,
          confidence: 'HIGH',
          visibleNumeral: '2000',
          evidence: ['Clear 2000 numeral', 'Magenta color palette'],
        },
        securityAssessment: null,
      } as any);

      const res = await scanWebImage(
        { imageBase64: 'fake-image', width: 500, height: 250 },
        'scan-2000',
        new AbortController().signal,
      );

      expect(res.status).toBe('INVALID');
      expect(res.denomination).toBeNull();
      expect(res.message).toContain('₹2000 is unsupported');
    });

    it('falls back to UNABLE_TO_VERIFY when cloud AI fails, preserving detected denomination', async () => {
      vi.spyOn(denominationModule, 'analyzeDenominationEvidence').mockResolvedValueOnce({
        denominationAssessment: {
          denomination: 500,
          detected: 500,
          confidence: 'HIGH',
          visibleNumeral: '500',
          evidence: ['Clear 500 numeral', 'Stone grey color'],
        },
        securityAssessment: null,
      } as any);

      vi.spyOn(visualModule, 'analyzeVisualSecurity').mockResolvedValueOnce(null);

      const res = await scanWebImage(
        { imageBase64: 'fake-image', width: 500, height: 250 },
        'scan-500-fail',
        new AbortController().signal,
      );

      expect(res.denomination).toBe(500);
      expect(res.status).toBe('UNABLE_TO_VERIFY');
      expect(res.message).toBe(
        'Denomination identified. Visual security analysis could not be completed.',
      );
    });

    it('correctly accepts and parses normal circulating denominations', () => {
      const valid = {
        denomination: 500,
        imageQuality: 'GOOD',
        documentType: 'NORMAL_BANKNOTE',
        securityAssessment: 'VISUALLY_CONSISTENT',
        observations: [
          { feature: 'layout', status: 'PRESENT', reason: 'Matching Red Fort reverse' },
        ],
        warnings: [],
      };
      const parsed = parseSecurityOutput(valid);
      expect(parsed.denomination).toBe(500);
      expect(parsed.securityAssessment).toBe('VISUALLY_CONSISTENT');
    });
  });
});
