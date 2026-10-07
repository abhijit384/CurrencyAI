import { describe, expect, it, vi } from 'vitest';
import { exchangeOAuthCodeOnce } from '../lib/oauthExchangeGuard';

describe('OAuth callback exchange guard', () => {
  it('shares exactly one exchange request across rerenders and effect replays', async () => {
    const exchange = vi.fn(async () => ({ userId: 'user-1' }));
    const firstRender = exchangeOAuthCodeOnce('grant-rerender-test', exchange);
    const strictModeReplay = exchangeOAuthCodeOnce('grant-rerender-test', exchange);
    const navigationRerender = exchangeOAuthCodeOnce('grant-rerender-test', exchange);

    await expect(Promise.all([firstRender, strictModeReplay, navigationRerender])).resolves.toEqual([
      { userId: 'user-1' }, { userId: 'user-1' }, { userId: 'user-1' },
    ]);
    expect(exchange).toHaveBeenCalledTimes(1);
  });

  it('does not exchange a callback code restored after a prior attempt in the same tab', async () => {
    const code = 'grant-restored-callback-test';
    const bytes = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
    const fingerprint = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
    const getItem = vi.fn(() => '1');
    vi.stubGlobal('window', { sessionStorage: { getItem, setItem: vi.fn() } });
    vi.resetModules();
    const { exchangeOAuthCodeOnce: freshPageGuard } = await import('../lib/oauthExchangeGuard');
    const exchange = vi.fn(async () => ({ userId: 'must-not-exchange' }));

    await expect(freshPageGuard(code, exchange)).rejects.toThrow('OAUTH_CODE_ALREADY_ATTEMPTED');
    expect(getItem).toHaveBeenCalledWith(`currencyai:oauth-attempt:${fingerprint}`);
    expect(exchange).not.toHaveBeenCalled();
  });
});
