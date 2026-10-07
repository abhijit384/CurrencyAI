import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env, parseEnvironment } from '../src/config/env.js';
import { AIProviderManager } from '../src/services/aiProviders/aiProviderManager.js';
import { GROQ_EVIDENCE_PROMPT } from '../src/services/aiProviders/groqProvider.js';
import { scanWebImage } from '../src/services/webScanService.js';
import { analyzeVisualSecurity } from '../src/services/visualSecurityService.js';
import { runGeminiUsageScope, aiProviderSummary } from '../src/services/geminiUsage.js';

const saved = { ...env };
const manager = new AIProviderManager();
const front = { imageBase64: '/9j/' + 'A'.repeat(200), width: 1280, height: 600 };
const security = {
  documentType: 'NORMAL_BANKNOTE',
  denomination: 500,
  imageQuality: 'GOOD',
  securityAssessment: 'VISUALLY_CONSISTENT',
  confidence: 'HIGH',
  observations: [
    { feature: 'layout', status: 'PRESENT', reason: 'Visible numeral 500 and Red Fort design.' },
  ],
  suspiciousObservations: [],
  warnings: [],
};
const denomination = {
  denominationAssessment: {
    denomination: 500,
    confidence: 'HIGH',
    visibleNumeral: '500',
    evidence: ['Visible 500 numeral.', 'Red Fort reverse design.'],
  },
};
function wire(provider: string, raw: unknown) {
  return new Response(
    JSON.stringify(
      provider === 'gemini'
        ? {
            candidates: [
              { finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(raw) }] } },
            ],
          }
        : { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(raw) } }] },
    ),
  );
}
function providerAt(url: unknown) {
  return String(url).includes('googleapis')
    ? 'gemini'
    : String(url).includes('groq.com')
      ? 'groq'
      : 'openrouter';
}
const request = () => ({
  prompt: 'Existing security prompt',
  context: {},
  images: [front.imageBase64],
  responseJsonSchema: { type: 'object' },
  trace: { operation: 'security' as const, scanId: 'fixture-' + Math.random() },
});
function install(outcomes: Record<string, unknown>) {
  const calls: string[] = [];
  const fetcher = vi.fn(async (url: unknown) => {
    const provider = providerAt(url);
    calls.push(provider);
    const result = outcomes[provider];
    if (result instanceof Error) throw result;
    if (typeof result === 'number')
      return new Response(JSON.stringify({ error: { message: 'Provider unavailable' } }), {
        status: result,
      });
    return wire(provider, result);
  });
  vi.stubGlobal('fetch', fetcher);
  return { calls, fetcher };
}
beforeEach(() => {
  Object.assign(env, {
    AI_PROVIDER_PRIMARY: 'gemini',
    AI_PROVIDER_SECONDARY: 'groq',
    AI_PROVIDER_TERTIARY: 'openrouter',
    GEMINI_API_KEY: 'fixture-gemini',
    GEMINI_MODEL: 'gemini-3.6-flash',
    GROQ_API_KEY: 'fixture-groq',
    GROQ_MODEL: 'qwen/qwen3.8-27b',
    OPENROUTER_API_KEY: 'fixture-openrouter',
    OPENROUTER_MODEL: 'dots-studio/dots-3-note-preview:free',
    AI_CLOUD_TIMEOUT_MS: 30000,
  });
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  for (const name of Object.keys(env)) if (!(name in saved)) Reflect.deleteProperty(env, name);
  Object.assign(env, saved);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('fixed Gemini Groq free Dots failover', () => {
  it('stops immediately on valid Gemini success', async () => {
    const { calls } = install({ gemini: security });
    expect(await manager.requestStructuredEvidence(request())).toMatchObject({
      securityAssessment: 'VISUALLY_CONSISTENT',
    });
    expect(calls).toEqual(['gemini']);
  });
  it.each([429, 502, 503, 504, 401, 402, 403])(
    'Gemini %i fails over once to Groq without Gemini retry',
    async (status) => {
      const { calls } = install({ gemini: status, groq: security });
      expect(await manager.requestStructuredEvidence(request())).toMatchObject({
        denomination: 500,
      });
      expect(calls).toEqual(['gemini', 'groq']);
    },
  );
  it.each([new DOMException('Timed out', 'TimeoutError'), new TypeError('Socket failure')])(
    'transport failure proceeds to Groq',
    async (error) => {
      const { calls } = install({ gemini: error, groq: security });
      expect(await manager.requestStructuredEvidence(request())).not.toBeNull();
      expect(calls).toEqual(['gemini', 'groq']);
    },
  );
  it('Gemini canonical schema failure proceeds to Groq', async () => {
    const { calls } = install({
      gemini: { ...security, imageQuality: 'WRONG_ENUM' },
      groq: security,
    });
    expect(await manager.requestStructuredEvidence(request())).not.toBeNull();
    expect(calls).toEqual(['gemini', 'groq']);
  });
  it.each([429, 401, 403, 503])('Groq %i proceeds once to Dots', async (status) => {
    const { calls } = install({ gemini: 503, groq: status, openrouter: security });
    expect(await manager.requestStructuredEvidence(request())).not.toBeNull();
    expect(calls).toEqual(['gemini', 'groq', 'openrouter']);
  });
  it('empty Groq content fails over to Dots', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: unknown) => {
        const p = providerAt(url);
        calls.push(p);
        return p === 'gemini'
          ? new Response('{}', { status: 503 })
          : p === 'groq'
            ? new Response(
                JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: '' } }] }),
              )
            : wire(p, security);
      }),
    );
    expect(await manager.requestStructuredEvidence(request())).not.toBeNull();
    expect(calls).toEqual(['gemini', 'groq', 'openrouter']);
  });
  it('malformed Gemini JSON fails over', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: unknown) => {
        const p = providerAt(url);
        calls.push(p);
        return p === 'gemini'
          ? new Response(
              JSON.stringify({
                candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{broken' }] } }],
              }),
            )
          : wire(p, security);
      }),
    );
    expect(await manager.requestStructuredEvidence(request())).not.toBeNull();
    expect(calls).toEqual(['gemini', 'groq']);
  });
  it('Dots 402 ends the chain with no retry', async () => {
    const { calls } = install({ gemini: 503, groq: 503, openrouter: 402 });
    expect(await manager.requestStructuredEvidence(request())).toBeNull();
    expect(calls).toEqual(['gemini', 'groq', 'openrouter']);
  });
  it.each(['SUSPICIOUS', 'UNABLE_TO_VERIFY'])(
    'valid %s is a terminal business result',
    async (assessment) => {
      const { calls } = install({ gemini: { ...security, securityAssessment: assessment } });
      expect(await manager.requestStructuredEvidence(request())).toMatchObject({
        securityAssessment: assessment,
      });
      expect(calls).toEqual(['gemini']);
    },
  );
  it('valid specimen stops the chain', async () => {
    const { calls } = install({
      gemini: {
        ...security,
        documentType: 'SPECIMEN_OR_SAMPLE',
        securityAssessment: 'UNABLE_TO_VERIFY',
      },
    });
    expect(await manager.requestStructuredEvidence(request())).toMatchObject({
      documentType: 'SPECIMEN_OR_SAMPLE',
    });
    expect(calls).toEqual(['gemini']);
  });
  it.each(['LOW', undefined])(
    'uncertain confidence %s never becomes visually consistent',
    async (confidence) => {
      const { calls } = install({ gemini: { ...security, confidence } });
      expect(await manager.requestStructuredEvidence(request())).toMatchObject({
        securityAssessment: 'UNABLE_TO_VERIFY',
      });
      expect(calls).toEqual(['gemini']);
    },
  );
  it('poor quality never becomes visually consistent', async () => {
    install({ gemini: { ...security, imageQuality: 'POOR' } });
    expect(await manager.requestStructuredEvidence(request())).toMatchObject({
      securityAssessment: 'UNABLE_TO_VERIFY',
    });
  });
  it.each([2000, null])(
    'unsupported/background denomination %s never triggers provider shopping',
    async (value) => {
      const da = {
        denominationAssessment: {
          denomination: value,
          confidence: 'LOW',
          visibleNumeral: value === 2000 ? '2000' : null,
          evidence: value ? ['Visible 2000 numeral.'] : [],
        },
      };
      const { calls } = install({ gemini: da });
      const result = await scanWebImage(front, 'business-' + value, new AbortController().signal);
      expect(result.denomination).toBeNull();
      if (value === 2000)
        expect(result).toMatchObject({ status: 'INVALID', unsupported_2000: true });
      expect(calls).toEqual(['gemini']);
    },
  );
  it('all security providers failing preserves established 500 through the real web service', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: unknown, init: RequestInit) => {
        const p = providerAt(url);
        calls.push(p);
        const body = JSON.parse(String(init.body));
        return p === 'gemini' &&
          String(body.systemInstruction?.parts?.[0]?.text).includes('Independently inspect')
          ? wire(p, denomination)
          : new Response('{}', { status: 503 });
      }),
    );
    expect(await scanWebImage(front, 'preserve-500', new AbortController().signal)).toMatchObject({
      denomination: 500,
      status: 'UNABLE_TO_VERIFY',
    });
    expect(calls).toEqual(['gemini', 'gemini', 'groq', 'openrouter']);
  });
  it('local expected denomination is left intact after total cloud failure', async () => {
    const { calls } = install({ gemini: 503, groq: 503, openrouter: 503 });
    const input = {
      front,
      denomination: '500' as const,
      confidence: 0.99,
      ocr: null,
      quality: {
        acceptable: true,
        blurScore: null,
        brightness: 'good' as const,
        contrast: 'good' as const,
        glareDetected: false,
        multipleNotesLikely: false,
        noteCoverage: null,
        perspectiveAcceptable: null,
        reasonCodes: [],
      },
    };
    expect(await analyzeVisualSecurity(input)).toBeNull();
    expect(input.denomination).toBe('500');
    expect(calls).toEqual(['gemini', 'groq', 'openrouter']);
  });
  it('shared deadline stops later operations in the same scan and cancels a hung attempt', async () => {
    vi.useFakeTimers();
    env.AI_CLOUD_TIMEOUT_MS = 100;
    const fetcher = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal('fetch', fetcher);
    await runGeminiUsageScope('fixture', 'deadline-' + Math.random(), async () => {
      const pending = manager.requestStructuredEvidence(request());
      await vi.advanceTimersByTimeAsync(101);
      expect(await pending).toBeNull();
      expect(await manager.requestStructuredEvidence(request())).toBeNull();
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('client cancellation does not invoke secondary providers', async () => {
    const { calls } = install({ gemini: security });
    const controller = new AbortController();
    controller.abort();
    expect(
      await manager.requestStructuredEvidence({ ...request(), signal: controller.signal }),
    ).toBeNull();
    expect(calls).toEqual([]);
  });
  it('logs neutral winning provider metadata without images or headers', async () => {
    install({ gemini: 503, groq: security });
    await runGeminiUsageScope('fixture', 'logs-' + Math.random(), async () => {
      await manager.requestStructuredEvidence(request());
      expect(aiProviderSummary()).toMatchObject({
        winningProvider: 'groq',
        providersAttempted: [
          { provider: 'gemini', providerPosition: 1, httpStatus: 503 },
          { provider: 'groq', providerPosition: 2, httpStatus: 200 },
        ],
      });
    });
    const printed = JSON.stringify(vi.mocked(console.info).mock.calls);
    expect(printed).toContain('[CurrencyAI AI Provider] attempt');
    expect(printed).not.toContain(front.imageBase64);
    expect(printed).not.toContain('fixture-groq');
  });
  it('Groq hardening and Dots zero-price reasoning options are isolated to their providers', async () => {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: unknown, init: RequestInit) => {
        const p = providerAt(url);
        bodies.push(JSON.parse(String(init.body)));
        return p === 'openrouter' ? wire(p, security) : new Response('{}', { status: 503 });
      }),
    );
    await manager.requestStructuredEvidence(request());
    expect(JSON.stringify(bodies[1])).toContain(GROQ_EVIDENCE_PROMPT);
    expect(JSON.stringify(bodies[0])).not.toContain(GROQ_EVIDENCE_PROMPT);
    expect(bodies[2]).toMatchObject({
      model: 'dots-studio/dots-3-note-preview:free',
      reasoning: { enabled: false },
      provider: { max_price: { prompt: 0, completion: 0 } },
    });
    expect(bodies[1]).toHaveProperty('response_format.json_schema.strict', true);
    expect(bodies[0]).not.toHaveProperty('reasoning');
  });
  it('rejects paid OpenRouter models and changed provider order in configuration', () => {
    expect(() =>
      parseEnvironment({
        AI_PROVIDER_PRIMARY: 'gemini',
        OPENROUTER_MODEL: 'google/gemini-3.6-flash',
      }),
    ).toThrow();
    expect(() => parseEnvironment({ AI_PROVIDER_SECONDARY: 'openrouter' })).toThrow();
  });
});
