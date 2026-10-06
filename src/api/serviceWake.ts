/** Wake only a remote HTTPS service; never replay auth, OTP, history or Gemini POSTs. */
export function createServiceWake(fetcher: typeof fetch = (...args) => fetch(...args), attemptMs = 30000) {
  let readyAt = 0;
  let readyOrigin = '';
  let pending: Promise<void> | null = null;
  return async (origin: string, owner?: AbortSignal) => {
    if (!origin.startsWith('https://')) return;
    if (owner?.aborted) throw new Error('REQUEST_CANCELLED');
    if (readyOrigin === origin && Date.now() - readyAt < 10 * 60000) return;
    pending ??= (async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), attemptMs);
          try {
            const response = await fetcher(origin.replace(/\/$/, '') + '/health', { signal: controller.signal });
            if (response.ok && (await response.json() as { status?: string }).status === 'ok') {
              readyAt = Date.now(); readyOrigin = origin; return;
            }
            if (![502, 503, 504].includes(response.status)) throw new Error('SERVICE_WAKE_REJECTED');
          } finally { clearTimeout(timer); }
        } catch (error) {
          if (error instanceof Error && error.message === 'SERVICE_WAKE_REJECTED') throw error;
        }
      }
      throw new Error('SERVICE_WAKING_UNAVAILABLE');
    })().finally(() => { pending = null; });
    if (!owner) return pending;
    let cancel!: () => void;
    const aborted = new Promise<never>((_, reject) => {
      cancel = () => reject(new Error('REQUEST_CANCELLED'));
      owner.addEventListener('abort', cancel, { once: true });
      if (owner.aborted) cancel();
    });
    try { await Promise.race([pending, aborted]); }
    finally { owner.removeEventListener('abort', cancel); }
  };
}
export const ensureServiceAwake = createServiceWake();
