import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { env, getActiveSecurityProvider, getActiveSecurityModel } from '../src/config/env.js';
import { OpenRouterSecurityProvider } from '../src/services/aiProviders/openrouterProvider.js';
import { CompositeSecurityVisionProvider } from '../src/services/aiProviders/securityVisionProvider.js';
import { parseSecurityOutput } from '../src/validators/security.js';
import { scanWebImage } from '../src/services/webScanService.js';
import * as denominationModule from '../src/services/denominationEvidenceService.js';
import * as visualModule from '../src/services/visualSecurityService.js';

describe('AI Security Provider Layer', () => {
  const saved = { ...env };

  beforeEach(() => {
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

  describe('OpenRouter Request and Response Normalization', () => {
    it('sends correct headers, body format, and parses structured JSON output', async () => {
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
        expect(body.response_format).toEqual({ type: 'json_object' });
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
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(mockResponse))));

      const provider = new OpenRouterSecurityProvider();
      const result = await provider.requestStructuredEvidence({
        prompt: 'test',
        context: {},
        images: [],
        responseJsonSchema: {},
      });
      expect(result).toEqual({ status: 'ok', fenced: true });
    });
  });

  describe('Transient Fallback', () => {
    it('falls back from OpenRouter to Gemini on transient 503 error', async () => {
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

      expect(result).toEqual({ fallbackSuccess: true });
      expect(fetcher).toHaveBeenCalledTimes(3); // 2 OpenRouter attempts (with retry) + 1 Gemini fallback
    });

    it('does not fall back on permanent 400 client error', async () => {
      env.AI_SECURITY_PROVIDER = 'openrouter';
      env.OPENROUTER_API_KEY = 'test-or-key';
      env.GEMINI_API_KEY = 'test-gemini-key';
      env.GEMINI_MODEL = 'gemini-3.6-flash';

      const composite = new CompositeSecurityVisionProvider();

      const fetcher = vi.fn(async (url: string) => {
        if (url.includes('openrouter.ai')) {
          return new Response(JSON.stringify({ error: { message: 'Bad request' } }), { status: 400 });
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
      // Only called OpenRouter once, no fallback to Gemini
      expect(fetcher).toHaveBeenCalledOnce();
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

      // Cloud visual security fails (e.g. returns null)
      vi.spyOn(visualModule, 'analyzeVisualSecurity').mockResolvedValueOnce(null);

      const res = await scanWebImage(
        { imageBase64: 'fake-image', width: 500, height: 250 },
        'scan-500-fail',
        new AbortController().signal,
      );

      expect(res.denomination).toBe(500);
      expect(res.status).toBe('UNABLE_TO_VERIFY');
      expect(res.message).toBe('Denomination identified. Visual security analysis could not be completed.');
    });

    it('correctly accepts and parses normal circulating denominations', () => {
      const valid = {
        denomination: 500,
        imageQuality: 'GOOD',
        documentType: 'NORMAL_BANKNOTE',
        securityAssessment: 'VISUALLY_CONSISTENT',
        observations: [{ feature: 'layout', status: 'PRESENT', reason: 'Matching Red Fort reverse' }],
        warnings: [],
      };
      const parsed = parseSecurityOutput(valid);
      expect(parsed.denomination).toBe(500);
      expect(parsed.securityAssessment).toBe('VISUALLY_CONSISTENT');
    });
  });
});
