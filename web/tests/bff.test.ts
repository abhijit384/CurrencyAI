import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { NextRequest } from 'next/server';
const jar = vi.hoisted(() => ({
  values: new Map<string, string>(),
  set: vi.fn(),
  delete: vi.fn(),
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (key: string) => (jar.values.has(key) ? { value: jar.values.get(key) } : undefined),
    set: (key: string, value: string, options: unknown) => {
      jar.values.set(key, value);
      jar.set(key, value, options);
    },
    delete: (key: string) => {
      jar.values.delete(key);
      jar.delete(key);
    },
  }),
}));
vi.mock('../lib/serviceWake', () => ({ ensureServiceAwake: vi.fn(async () => {}) }));
import { GET, POST } from '../app/api/currency/[...path]/route';
const origin = 'http://localhost:3000';
const ctx = (path: string) => ({ params: Promise.resolve({ path: path.split('/') }) });
const post = (path: string, body: unknown = {}) =>
  POST(
    new NextRequest(origin + '/api/currency/' + path, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    ctx(path),
  );
const challenge = {
  purpose: 'signup',
  challengeId: 'challenge-private',
  emailHint: 'r***@example.com',
  expiresAt: Date.now() + 100000,
  resendAt: Date.now(),
};
beforeEach(() => {
  jar.values.clear();
  jar.set.mockClear();
  jar.delete.mockClear();
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe('server session boundary', () => {
  it('keeps access tokens in HttpOnly cookies, never JSON', async () => {
    jar.values.set('currencyai_challenge', JSON.stringify(challenge));
    vi.mocked(fetch).mockResolvedValue(Response.json({ token: 'server-token', user: { id: '1' } }));
    const res = await post('auth/verify', { code: '123456', challengeId: 'attacker-id' });
    expect(await res.json()).toEqual({ user: { id: '1' } });
    expect(jar.set).toHaveBeenCalledWith(
      'currencyai_session',
      'server-token',
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
    );
    expect(vi.mocked(fetch).mock.calls[0]?.[0].toString()).toMatch(/auth\/signup\/verify-otp$/);
    expect(JSON.parse(vi.mocked(fetch).mock.calls[0]?.[1]?.body as string)).toEqual({
      challengeId: 'challenge-private',
      code: '123456',
    });
  });
  it('production cookies are Secure', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();
    const routes = await import('../app/api/currency/[...path]/route');
    jar.values.set('currencyai_challenge', JSON.stringify(challenge));
    vi.mocked(fetch).mockResolvedValue(Response.json({ token: 'session', user: { id: '1' } }));
    await routes.POST(
      new NextRequest(origin + '/api/currency/auth/verify', {
        method: 'POST',
        headers: { Origin: origin },
        body: JSON.stringify({ code: '123456' }),
      }),
      ctx('auth/verify'),
    );
    expect(jar.set).toHaveBeenCalledWith(
      'currencyai_session',
      'session',
      expect.objectContaining({ secure: true }),
    );
  });
  it('keeps reset tokens private and uses the password OTP endpoint', async () => {
    jar.values.set('currencyai_challenge', JSON.stringify({ ...challenge, purpose: 'password' }));
    vi.mocked(fetch).mockResolvedValue(Response.json({ resetToken: 'private-reset' }));
    expect(await (await post('auth/verify', { code: '123456' })).json()).toEqual({ reset: true });
    expect(jar.values.get('currencyai_reset')).toBe('private-reset');
    expect(vi.mocked(fetch).mock.calls[0]?.[0].toString()).toMatch(/password\/verify-otp$/);
  });
  it('forwards private history with the server cookie only', async () => {
    jar.values.set('currencyai_session', 'secret');
    vi.mocked(fetch).mockResolvedValue(Response.json({ total: 0, history: [] }));
    await GET(new NextRequest(origin + '/api/currency/history'), ctx('history'));
    expect(vi.mocked(fetch).mock.calls[0]?.[1]?.headers).toEqual(
      expect.objectContaining({ Authorization: 'Bearer secret' }),
    );
  });
  it('proxies AI customer-care chat without requiring a session', async () => {
    vi.mocked(fetch).mockResolvedValue(Response.json({
      answer: 'Use Profile to request account deletion and confirm it by email code.',
      resolved: true,
      category: 'account',
      ticketSummary: '',
    }));
    const messages = [{ role: 'user', content: 'How do I delete my account?' }];
    const response = await post('support/assistant/chat', { messages });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ resolved: true, category: 'account' });
    expect(vi.mocked(fetch).mock.calls[0]?.[0].toString()).toMatch(/support\/assistant\/chat$/);
    expect(vi.mocked(fetch).mock.calls[0]?.[1]?.headers).not.toHaveProperty('Authorization');
    expect(JSON.parse(vi.mocked(fetch).mock.calls[0]?.[1]?.body as string)).toEqual({ messages });
  });
  it('blocks cross-origin writes before contacting the backend', async () => {
    const res = await POST(
      new NextRequest(origin + '/api/currency/auth/login', {
        method: 'POST',
        headers: { Origin: 'https://attacker.example' },
        body: '{}',
      }),
      ctx('auth/login'),
    );
    expect(res.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('rejects oversized chunked bodies even without content-length', async () => {
    expect((await post('scan', { image: 'x'.repeat(7000001) })).status).toBe(413);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('logout clears all session and verification state', async () => {
    jar.values.set('currencyai_session', 'old');
    await post('auth/logout');
    expect(jar.values.has('currencyai_session')).toBe(false);
    expect(jar.delete).toHaveBeenCalledWith('currencyai_reset');
  });
  it('invalidated backend session deletes the web cookie without exposing errors', async () => {
    jar.values.set('currencyai_session', 'old');
    vi.mocked(fetch).mockResolvedValue(
      Response.json({ code: 'INVALID_TOKEN', stack: 'private' }, { status: 401 }),
    );
    const res = await GET(new NextRequest(origin + '/api/currency/auth/me'), ctx('auth/me'));
    expect(await res.json()).toEqual({ code: 'INVALID_TOKEN' });
    expect(jar.delete).toHaveBeenCalledWith('currencyai_session');
  });
});
