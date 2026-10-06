import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/storage/tokenStorage', () => ({
  tokenStorage: { get: vi.fn(async () => null), set: vi.fn(), clear: vi.fn() },
}));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { apiBaseUrl: 'http://127.0.0.1:5000' } } },
}));
import { apiRequest, checkApiHealth } from '@/api/client';

describe('API error classification', () => {
  beforeEach(() => {
    vi.stubGlobal('__DEV__', false);
    vi.restoreAllMocks();
  });
  it('preserves HTTP authentication failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              code: 'INVALID_CREDENTIALS',
              message: 'Email or password is incorrect.',
            }),
            { status: 401 },
          ),
      ),
    );
    await expect(apiRequest('/auth/login')).rejects.toMatchObject({
      code: 'HTTP_401',
      status: 401,
      serverCode: 'INVALID_CREDENTIALS',
    });
  });
  it('classifies unreadable successful responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('not-json', { status: 200 })),
    );
    await expect(apiRequest('/health')).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });
  it('classifies transport failure separately from HTTP errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Network request failed');
      }),
    );
    await expect(apiRequest('/health')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    const health = await checkApiHealth();
    expect(health).toMatchObject({ ok: false, category: 'SERVER_UNAVAILABLE' });
  });
});
