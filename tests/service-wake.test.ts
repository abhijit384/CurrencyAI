import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServiceWake } from '../src/api/serviceWake';
afterEach(() => vi.useRealTimers());
describe('bounded cloud service wake', () => {
  it('skips LAN, coalesces remote wake, and remembers readiness', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('{"status":"ok"}'));
    const wake = createServiceWake(fetcher);
    await wake('http://192.168.29.132:5000'); expect(fetcher).not.toHaveBeenCalled();
    await Promise.all([wake('https://api.example.com'), wake('https://api.example.com')]);
    await wake('https://api.example.com'); expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]![0]).toBe('https://api.example.com/health');
  });
  it('retries health once for transient startup, without posting a payload', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(new Response('{"status":"ok"}'));
    await createServiceWake(fetcher)('https://api.example.com');
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const call of fetcher.mock.calls) expect(call[1].body).toBeUndefined();
  });
  it('bounds timeout attempts and stops after two health failures', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn((_url, init) => new Promise<Response>((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new Error('timeout')))));
    const result = createServiceWake(fetcher as typeof fetch, 100)('https://api.example.com');
    const assertion = expect(result).rejects.toThrow('SERVICE_WAKING_UNAVAILABLE');
    await vi.advanceTimersByTimeAsync(201); await assertion;
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('cancels the owner without performing its later action', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('{"status":"ok"}'));
    const owner = new AbortController(); owner.abort();
    await expect(createServiceWake(fetcher)('https://api.example.com', owner.signal)).rejects.toThrow('REQUEST_CANCELLED');
    expect(fetcher).not.toHaveBeenCalled();
  });
});
