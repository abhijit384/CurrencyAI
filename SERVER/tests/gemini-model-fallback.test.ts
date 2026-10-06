import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { env, parseEnvironment } from '../src/config/env.js';
import { requestStructuredEvidence } from '../src/services/geminiStructuredEvidence.js';
import { completeGeminiUsage, runGeminiUsageScope } from '../src/services/geminiUsage.js';
const saved = { ...env };
const success = () => new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"accepted":true}' }] } }] }));
const run = (scanId = 'fallback') => requestStructuredEvidence('unchanged prompt', { denomination: '100' }, ['image'], { type: 'object' }, undefined, { scanId, operation: 'security' }, 1000, undefined, { verifyCapability: false, thinkingLevel: 'LOW' });
beforeEach(() => {
  env.GEMINI_API_KEY = 'private-test-key'; env.GEMINI_MODEL = 'gemini-3.8-flash'; env.GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash';
  vi.spyOn(console, 'info').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { Object.assign(env, saved); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it('normal success uses only the primary once', async () => {
  const fetcher = vi.fn(async (_url: string) => success()); vi.stubGlobal('fetch', fetcher);
  expect(await run()).toEqual({ accepted: true }); expect(fetcher).toHaveBeenCalledOnce();
  expect(String(fetcher.mock.calls[0]?.[0])).toContain('gemini-3.8-flash:generateContent');
});
it.each(['503', 'overload', 'timeout'])('%s uses exactly one full Flash fallback with identical prompt/image/schema and correct usage', async (failure) => {
  const fetcher = vi.fn().mockImplementationOnce(async () => {
    if (failure === 'timeout') throw new DOMException('timed out', 'TimeoutError');
    return new Response(JSON.stringify({ error: { status: 'UNAVAILABLE', message: 'Provider overloaded' } }), { status: 503 });
  }).mockResolvedValueOnce(success()); vi.stubGlobal('fetch', fetcher);
  const scan = 'full-' + failure;
  expect(await runGeminiUsageScope('test', scan, () => run(scan))).toEqual({ accepted: true });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls.map(c => c[0])).toEqual([
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent',
  ]);
  expect(fetcher.mock.calls[0]?.[1].body).toBe(fetcher.mock.calls[1]?.[1].body);
  expect(completeGeminiUsage('test', scan)).toMatchObject({ securityRequests: 2, retries: 1, totalGeminiRequests: 2 });
});
it('fallback failure stops after two requests with no cycling', async () => {
  const fetcher = vi.fn(async () => new Response('{}', { status: 503 })); vi.stubGlobal('fetch', fetcher);
  expect(await run()).toBeNull(); expect(fetcher).toHaveBeenCalledTimes(2);
});
it.each([
  [503, { status: 'RESOURCE_EXHAUSTED', message: 'Daily quota exhausted' }],
  [401, { status: 'UNAUTHENTICATED' }], [404, { status: 'NOT_FOUND' }], [400, { status: 'INVALID_ARGUMENT' }],
])('HTTP %s specific permanent error makes no fallback or retry', async (status, error) => {
  const fetcher = vi.fn(async () => new Response(JSON.stringify({ error }), { status })); vi.stubGlobal('fetch', fetcher);
  expect(await run()).toBeNull(); expect(fetcher).toHaveBeenCalledOnce();
});
it('invalid successful JSON makes no fallback', async () => {
  const fetcher = vi.fn(async () => new Response('bad JSON')); vi.stubGlobal('fetch', fetcher);
  expect(await run()).toBeNull(); expect(fetcher).toHaveBeenCalledOnce();
});
it.each(['gemini-3.5-flash-lite', 'gemini-3.8-flash-lite', 'grok', 'openrouter', 'gemini-3.8-pro'])('rejects forbidden model %s at startup', model => {
  expect(() => parseEnvironment({ GEMINI_MODEL: model })).toThrow('GEMINI_MODEL');
  expect(() => parseEnvironment({ GEMINI_SECURITY_MODEL: model })).toThrow('GEMINI_SECURITY_MODEL');
  expect(() => parseEnvironment({ GEMINI_FALLBACK_MODEL: model })).toThrow('GEMINI_FALLBACK_MODEL');
});
it('validated fallback is exposed and other fallback models are rejected', () => {
  expect(parseEnvironment({ GEMINI_FALLBACK_MODEL: 'gemini-3.5-flash' }).GEMINI_FALLBACK_MODEL).toBe('gemini-3.5-flash');
  expect(() => parseEnvironment({ GEMINI_FALLBACK_MODEL: 'gemini-3.8-flash' })).toThrow('GEMINI_FALLBACK_MODEL');
});

it.each(['rate', 'network'])('%s preserves bounded same-model retry without triggering fallback', async (failure) => {
  const fetcher = vi.fn().mockImplementationOnce(async () => {
    if (failure === 'network') throw new TypeError('network unavailable');
    return new Response(JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED', message: 'Rate limit per minute exceeded' } }), { status: 429 });
  }).mockResolvedValueOnce(success()); vi.stubGlobal('fetch', fetcher);
  expect(await run()).toEqual({ accepted: true }); expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls.every(c => String(c[0]).includes('gemini-3.8-flash:generateContent'))).toBe(true);
});
it('Lite override is blocked even when bypassing startup validation in a test', async () => {
  const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
  expect(await requestStructuredEvidence('test', {}, [], {}, undefined, {}, 1000, undefined, { model: 'gemini-3.5-flash-lite' })).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
});
it('cancellation during fallback backoff stops before the second fetch', async () => {
  const controller = new AbortController();
  const fetcher = vi.fn(async () => new Response('{}', { status: 503 })); vi.stubGlobal('fetch', fetcher);
  const pending = requestStructuredEvidence('test', {}, [], {}, undefined, {}, 1000, controller.signal, { verifyCapability: false });
  await vi.waitFor(() => expect(console.info).toHaveBeenCalledWith('[CurrencyAI Gemini] fallback', expect.any(Object)));
  controller.abort(); expect(await pending).toBeNull(); expect(fetcher).toHaveBeenCalledOnce();
});
