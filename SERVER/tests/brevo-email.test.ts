import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';
import { emailService } from '../src/services/emailService.js';
const saved = { EMAIL_PROVIDER: env.EMAIL_PROVIDER, EMAIL_FROM: env.EMAIL_FROM, BREVO_API_KEY: env.BREVO_API_KEY };
afterEach(() => { Object.assign(env, saved); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
const configure = () => Object.assign(env, { EMAIL_PROVIDER: 'brevo', EMAIL_FROM: 'verified@example.com', BREVO_API_KEY: 'fixture-key' });
describe('Brevo HTTPS email transport', () => {
  it.each(['signup', 'login', 'password_reset'] as const)('sends existing %s OTP through HTTPS without generating another OTP', async purpose => {
    configure(); const fetcher = vi.fn().mockResolvedValue(new Response('{"messageId":"fixture"}', { status: 201 }));
    vi.stubGlobal('fetch', fetcher);
    await emailService.sendOtp({ to: 'test@example.com', code: '123456', purpose });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.headers['api-key']).toBe('fixture-key');
    const payload = JSON.parse(init.body);
    expect(payload.sender).toEqual({ email: 'verified@example.com', name: 'CurrencyAI' });
    expect(payload.to).toEqual([{ email: 'test@example.com' }]);
    expect(payload.textContent).toContain('123456');
    expect(payload.textContent).toContain('5 minutes');
  });
  it.each([401, 429, 500])('fails safely on Brevo %s with no retry or sensitive logging', async status => {
    configure(); const log = vi.spyOn(console, 'error');
    const fetcher = vi.fn().mockResolvedValue(new Response('private provider body 123456', { status }));
    vi.stubGlobal('fetch', fetcher);
    await expect(emailService.sendOtp({ to: 'test@example.com', code: '123456', purpose: 'login' })).rejects.toMatchObject({ code: 'EMAIL_SERVICE_UNAVAILABLE', status: 503 });
    expect(fetcher).toHaveBeenCalledTimes(1); expect(log).not.toHaveBeenCalled();
  });
  it('does not silently fall back to SMTP on a network failure', async () => {
    configure(); const fetcher = vi.fn().mockRejectedValue(new Error('private error'));
    vi.stubGlobal('fetch', fetcher);
    await expect(emailService.sendOtp({ to: 'test@example.com', code: '123456', purpose: 'signup' })).rejects.toMatchObject({ code: 'EMAIL_SERVICE_UNAVAILABLE' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
