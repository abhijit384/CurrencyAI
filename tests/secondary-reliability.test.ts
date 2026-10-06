import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/storage/tokenStorage', () => ({ tokenStorage: { get: vi.fn(async () => null) } }));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { apiBaseUrl: 'http://localhost:5000' } } },
}));
import { apiRequest } from '@/api/client';
import { secondaryRequest } from '@/api/secondaryRequest';
beforeEach(() => {
  vi.stubGlobal('__DEV__', false);
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('real API cancellation and single backend retry ownership', () => {
  it('does not multiply vendor retries after the outer request deadline', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init.signal!.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    );
    vi.stubGlobal('fetch', fetcher);
    const pending = secondaryRequest('/analysis/security', {}, 20).catch((error) => error);
    await vi.advanceTimersByTimeAsync(400);
    expect(await pending).toMatchObject({ code: 'TIMEOUT' });
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('keeps old owner cancellation separate from a new request controller', async () => {
    const signals: AbortSignal[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        signals.push(init.signal!);
        if (signals.length === 1)
          return new Promise<Response>((_, reject) => {
            init.signal!.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
          });
        return new Response(JSON.stringify({ ok: true }));
      }),
    );
    const a = new AbortController();
    const b = new AbortController();
    const old = apiRequest('/analysis/security', { signal: a.signal }).catch((error) => error);
    await vi.waitFor(() => expect(signals).toHaveLength(1));
    a.abort();
    expect(await old).toMatchObject({ code: 'ABORTED' });
    await expect(apiRequest('/analysis/security', { signal: b.signal })).resolves.toEqual({
      ok: true,
    });
    a.abort();
    expect(signals[1]!.aborted).toBe(false);
  });
  it.each([429, 502, 503, 504])(
    'never multiplies the server-owned retry for HTTP %i',
    async (status) => {
      const fetcher = vi.fn(
        async () =>
          new Response(JSON.stringify({ code: 'GEMINI_5XX', secondaryRetryHandled: true }), {
            status,
          }),
      );
      vi.stubGlobal('fetch', fetcher);
      await expect(
        secondaryRequest('/analysis/security', { headers: { 'X-Scan-Id': 'B' } }),
      ).rejects.toMatchObject({ status });
      expect(fetcher).toHaveBeenCalledOnce();
    },
  );
  it('does not duplicate a paid request after an ambiguous network reset', async () => {
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => {
      throw new TypeError('connection reset');
    });
    vi.stubGlobal('fetch', fetcher);
    await expect(
      secondaryRequest('/analysis/denomination', {
        method: 'POST',
        body: '{"front":"B"}',
        headers: { 'X-Scan-Id': 'B' },
      }),
    ).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(new Headers(fetcher.mock.calls[0]?.[1].headers).get('X-Scan-Id')).toBe('B');
  });
  it.each([
    [400, 'VALIDATION_ERROR'],
    [429, 'EVIDENCE_RATE_LIMITED'],
    [503, 'GEMINI_SECURITY_SCHEMA_ERROR'],
    [503, 'DENOMINATION_SECONDARY_CONFIGURATION_ERROR'],
    [503, 'GEMINI_SECURITY_HTTP_403'],
  ])('does not retry deterministic HTTP %i / %s', async (status, code) => {
    const fetcher = vi.fn(
      async () => new Response(JSON.stringify({ code }), { status: Number(status) }),
    );
    vi.stubGlobal('fetch', fetcher);
    await expect(secondaryRequest('/analysis/security', {})).rejects.toMatchObject({
      serverCode: code,
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('does not dispatch a secondary request after owner cancellation', async () => {
    const owner = new AbortController();
    owner.abort();
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    await expect(
      secondaryRequest('/analysis/security', { signal: owner.signal }),
    ).rejects.toMatchObject({ code: 'ABORTED' });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
