const exchanges = new Map<string, Promise<unknown>>();

async function fingerprint(code: string) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Share one exchange promise across rerenders/remounts and remember attempts per tab. */
export function exchangeOAuthCodeOnce<T>(code: string, exchange: () => Promise<T>): Promise<T> {
  const existing = exchanges.get(code);
  if (existing) return existing as Promise<T>;

  const attempt = (async () => {
    try {
      const key = `currencyai:oauth-attempt:${await fingerprint(code)}`;
      if (window.sessionStorage.getItem(key)) throw new Error('OAUTH_CODE_ALREADY_ATTEMPTED');
      window.sessionStorage.setItem(key, '1');
    } catch (error) {
      if (error instanceof Error && error.message === 'OAUTH_CODE_ALREADY_ATTEMPTED') throw error;
      // In-memory deduplication still protects the exchange when browser storage is unavailable.
    }
    return exchange();
  })();
  exchanges.set(code, attempt);
  return attempt;
}
