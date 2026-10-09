import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { database, db } from '../src/config/database.js';
import { oauthRepository, OAUTH_GRANT_TTL_MS, hashOAuthValue } from '../src/repositories/oauthRepository.js';
import { userRepository } from '../src/repositories/userRepository.js';
import { authService } from '../src/services/authService.js';
import { oauthService } from '../src/services/oauthService.js';
import { passwordResetService } from '../src/services/passwordResetService.js';
import { otpService } from '../src/services/otpService.js';
import { emailService, type OtpEmail } from '../src/services/emailService.js';
import { env } from '../src/config/env.js';

const deliveredOtpMessages: OtpEmail[] = [];

afterAll(async () => {
  emailService.setDeliveryForTests(null);
  await database.close();
});
afterEach(() => vi.unstubAllGlobals());

const signing = generateKeyPairSync('rsa', { modulusLength: 2048 });
const exportedJwk = signing.publicKey.export({ format: 'jwk' }) as { kty: string; n: string; e: string };
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
function idToken(claims: Record<string, unknown>) {
  const header = encode({ alg: 'RS256', kid: 'currencyai-test-key' });
  const payload = encode(claims);
  const data = `${header}.${payload}`;
  const signature = sign('RSA-SHA256', Buffer.from(data), signing.privateKey).toString('base64url');
  return `${data}.${signature}`;
}
async function startGoogle(identity: { sub: string; email: string; nonce?: string; aud?: string }) {
  Object.assign(env, {
    GOOGLE_OAUTH_CLIENT_ID: 'currencyai-test-client',
    GOOGLE_OAUTH_CLIENT_SECRET: 'test-secret-only',
    GOOGLE_OAUTH_REDIRECT_URI: 'https://currencyai-5lac.onrender.com/auth/oauth/google/callback',
  });
  let token = '';
  const discovery = {
    issuer: 'https://accounts.google.com',
    authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    token_endpoint: 'https://oauth2.googleapis.com/token',
    jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
  };
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes('.well-known/openid-configuration'))
      return new Response(JSON.stringify(discovery), { status: 200 });
    if (url === discovery.token_endpoint)
      return new Response(JSON.stringify({ id_token: token }), { status: 200 });
    if (url === discovery.jwks_uri)
      return new Response(JSON.stringify({ keys: [{ ...exportedJwk, kid: 'currencyai-test-key', alg: 'RS256', use: 'sig' }] }), { status: 200 });
    return new Response('{}', { status: 404 });
  }));
  const authorize = new URL(await oauthService.start('google', 'web'));
  const state = authorize.searchParams.get('state')!;
  const saved = await database.get<{ nonce: string }>('SELECT nonce FROM oauth_states WHERE state_hash = ?',
    (await import('../src/repositories/oauthRepository.js')).hashOAuthValue(state));
  token = idToken({
    iss: 'https://accounts.google.com', aud: identity.aud ?? 'currencyai-test-client',
    exp: Math.floor(Date.now() / 1000) + 300, iat: Math.floor(Date.now() / 1000), nonce: identity.nonce ?? saved!.nonce,
    sub: identity.sub, email: identity.email, email_verified: true, name: 'OAuth Test User',
  });
  return oauthService.callback('google', state, 'provider-authorization-code');
}
async function startMicrosoft(identity: { sub: string; email: string }, extraClaims: Record<string, unknown> = {}) {
  const tid = '00112233-4455-6677-8899-aabbccddeeff';
  const issuer = `https://login.microsoftonline.com/${tid}/v2.0`;
  const tokenEndpoint = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
  const jwksUri = 'https://login.microsoftonline.com/common/discovery/v2.0/keys';
  Object.assign(env, {
    MICROSOFT_OAUTH_CLIENT_ID: 'currencyai-test-microsoft-client',
    MICROSOFT_OAUTH_CLIENT_SECRET: 'test-secret-only',
    MICROSOFT_OAUTH_TENANT: 'common',
    MICROSOFT_OAUTH_REDIRECT_URI: 'https://currencyai-5lac.onrender.com/auth/oauth/microsoft/callback',
  });
  const discovery = {
    issuer, authorization_endpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token_endpoint: tokenEndpoint, jwks_uri: jwksUri,
  };
  let token = '';
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes('.well-known/openid-configuration')) return Response.json(discovery);
    if (url === tokenEndpoint) return Response.json({ id_token: token });
    if (url === jwksUri) return Response.json({ keys: [{ ...exportedJwk, kid: 'currencyai-test-key', alg: 'RS256', use: 'sig' }] });
    return new Response('{}', { status: 404 });
  }));
  const authorize = new URL(await oauthService.start('microsoft', 'web'));
  const state = authorize.searchParams.get('state')!;
  const saved = await database.get<{ nonce: string }>('SELECT nonce FROM oauth_states WHERE state_hash = ?', hashOAuthValue(state));
  token = idToken({
    iss: issuer, aud: 'currencyai-test-microsoft-client', exp: Math.floor(Date.now() / 1000) + 300,
    iat: Math.floor(Date.now() / 1000), nonce: saved!.nonce, tid, sub: identity.sub,
    email: identity.email, name: 'Microsoft OAuth Test User', ...extraClaims,
  });
  return oauthService.callback('microsoft', state, 'provider-authorization-code');
}

describe('server-mediated OAuth storage and exchange', () => {
  beforeEach(() => {
    deliveredOtpMessages.length = 0;
    emailService.setDeliveryForTests(async (message) => {
      deliveredOtpMessages.push(message);
    });
    Object.assign(env, {
      GOOGLE_OAUTH_CLIENT_ID: undefined, GOOGLE_OAUTH_CLIENT_SECRET: undefined,
      GOOGLE_OAUTH_REDIRECT_URI: undefined, MICROSOFT_OAUTH_CLIENT_ID: undefined,
      MICROSOFT_OAUTH_CLIENT_SECRET: undefined,
    });
    db.exec('DELETE FROM oauth_login_grants; DELETE FROM oauth_states; DELETE FROM auth_identities; DELETE FROM users;');
  });

  it('creates the additive OAuth tables without changing the existing users table', () => {
    const tables = new Set((db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((row) => row.name));
    expect(tables.has('users')).toBe(true);
    expect(tables.has('auth_identities')).toBe(true);
    expect(tables.has('oauth_states')).toBe(true);
    expect(tables.has('oauth_login_grants')).toBe(true);
  });

  it('stores and consumes OAuth state only once', async () => {
    const state = await oauthRepository.createState({ provider: 'google', client: 'web', redirectUri: 'https://currency-ai-six.vercel.app/auth/oauth/callback', nonce: 'nonce-test', codeVerifier: 'verifier-test' });
    expect(state).not.toBe('nonce-test');
    const saved = await oauthRepository.consumeState(state);
    expect(saved?.provider).toBe('google');
    expect(saved?.nonce).toBe('nonce-test');
    expect(await oauthRepository.consumeState(state)).toBeUndefined();
  });

  it('rejects a wrong client target and permits one correct grant redemption', async () => {
    const user = await userRepository.create('OAuth User', 'oauth-user@example.test', 'provider-only-no-password', true);
    const code = await oauthRepository.createGrant(user.id, 'mobile', true);
    expect(await oauthRepository.consumeGrant(code, 'web')).toBeUndefined();
    const result = await oauthService.exchange(code, 'mobile');
    expect(result.firstLogin).toBe(true);
    expect(result.challengeId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(result.emailHint).toContain('@example.test');
    expect(result.expiresInSeconds).toBe(300);
    expect(Object.keys(result).sort()).toEqual([
      'challengeId', 'emailHint', 'expiresInSeconds', 'firstLogin', 'resendAvailableInSeconds',
    ]);
    expect(deliveredOtpMessages).toHaveLength(1);
    expect(deliveredOtpMessages[0]).toMatchObject({ to: user.email, purpose: 'login' });
    await expect(oauthService.exchange(code, 'mobile')).rejects.toMatchObject({ code: 'OAUTH_EXCHANGE_INVALID' });
  });

  it('stores provider and a five-minute expiry for web/mobile-bound grants', async () => {
    const user = await userRepository.create('OAuth User', 'grant-ttl@example.test', 'provider-only-no-password', true);
    const before = Date.now();
    const code = await oauthRepository.createGrant(user.id, 'web', false, 'microsoft');
    const row = await database.get<{ provider: string; client: string; created_at: number; expires_at: number }>(
      'SELECT provider,client,created_at,expires_at FROM oauth_login_grants WHERE code_hash = ?', hashOAuthValue(code),
    );
    expect(row?.provider).toBe('microsoft');
    expect(row?.client).toBe('web');
    expect(row?.created_at).toBeGreaterThanOrEqual(before);
    expect(row?.expires_at! - row?.created_at!).toBe(OAUTH_GRANT_TTL_MS);
    expect(row?.expires_at! - Date.now()).toBeGreaterThan(0);
  });

  it('allows only one successful concurrent grant exchange', async () => {
    const user = await userRepository.create('OAuth User', 'grant-race@example.test', 'provider-only-no-password', true);
    const code = await oauthRepository.createGrant(user.id, 'web', false, 'google');
    const results = await Promise.allSettled([
      oauthService.exchange(code, 'web'),
      oauthService.exchange(code, 'web'),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
  });

  it('rolls grant consumption back when user lookup fails internally', async () => {
    const user = await userRepository.create('OAuth User', 'grant-rollback@example.test', 'provider-only-no-password', true);
    const code = await oauthRepository.createGrant(user.id, 'mobile', true, 'google');
    const findUser = vi.spyOn(userRepository, 'findById').mockRejectedValueOnce(new Error('temporary user lookup failure'));
    await expect(oauthService.exchange(code, 'mobile')).rejects.toThrow('temporary user lookup failure');
    findUser.mockRestore();
    await expect(oauthService.exchange(code, 'mobile')).resolves.toMatchObject({
      challengeId: expect.any(String), firstLogin: true,
    });
  });

  it('rejects expired grants', async () => {
    const user = await userRepository.create('OAuth User', 'expired-user@example.test', 'provider-only-no-password', true);
    const code = await oauthRepository.createGrant(user.id, 'web', false);
    const { hashOAuthValue } = await import('../src/repositories/oauthRepository.js');
    await database.run('UPDATE oauth_login_grants SET expires_at = ? WHERE code_hash = ?', Date.now() - 1, hashOAuthValue(code));
    await expect(oauthService.exchange(code, 'web')).rejects.toMatchObject({ code: 'OAUTH_EXCHANGE_INVALID' });
  });

  it('fails closed when provider credentials are not configured', async () => {
    await expect(oauthService.start('google', 'web')).rejects.toMatchObject({ code: 'OAUTH_PROVIDER_UNAVAILABLE', status: 503 });
    await expect(oauthService.start('microsoft', 'mobile')).rejects.toMatchObject({ code: 'OAUTH_PROVIDER_UNAVAILABLE', status: 503 });
  });

  it('validates a provider-signed ID token and supports first-time and returning login', async () => {
    const first = await startGoogle({ sub: 'google-subject-1', email: 'verified@example.test' });
    const firstSession = await oauthService.exchange(first.code, 'web');
    expect(firstSession.firstLogin).toBe(true);
    expect(firstSession.challengeId).toMatch(/^[0-9a-f-]{36}$/i);
    const firstUser = await userRepository.findByEmail('verified@example.test');
    expect(firstUser).toBeDefined();
    const returning = await startGoogle({ sub: 'google-subject-1', email: 'verified@example.test' });
    const returningSession = await oauthService.exchange(returning.code, 'web');
    expect(returningSession.firstLogin).toBe(false);
    expect(await userRepository.findByEmail('verified@example.test')).toMatchObject({ id: firstUser!.id });
    expect(Object.keys(returningSession).sort()).toEqual([
      'challengeId', 'emailHint', 'expiresInSeconds', 'firstLogin', 'resendAvailableInSeconds',
    ]);
  });

  it('keeps Microsoft callback grants provider-bound and exchangeable', async () => {
    const callback = await startMicrosoft({ sub: 'microsoft-subject-1', email: 'microsoft@example.test' });
    const hash = hashOAuthValue(callback.code);
    expect(await database.get<{ provider: string; client: string }>(
      'SELECT provider,client FROM oauth_login_grants WHERE code_hash = ?', hash,
    )).toEqual({ provider: 'microsoft', client: 'web' });
    await expect(oauthService.exchange(callback.code, 'web')).resolves.toMatchObject({
      firstLogin: true, challengeId: expect.any(String), emailHint: expect.stringContaining('@example.test'),
    });
  });

  it('allows returning Microsoft sign-in by the signed subject without changing stored email', async () => {
    const first = await startMicrosoft({ sub: 'returning-ms', email: 'first@example.test' });
    await oauthService.exchange(first.code, 'web');
    const next = await startMicrosoft({ sub: 'returning-ms', email: 'changed@example.test' });
    await expect(oauthService.exchange(next.code, 'web')).resolves.toMatchObject({
      firstLogin: false, emailHint: expect.stringContaining('@example.test'),
    });
    expect(await userRepository.findByEmail('first@example.test')).toBeDefined();
    expect(await userRepository.findByEmail('changed@example.test')).toBeUndefined();
  });

  it('accepts an email-like Microsoft username as an unverified contact hint', async () => {
    const callback = await startMicrosoft({ sub: 'username-ms', email: 'unused@example.test' }, {
      email: undefined, preferred_username: ' User@Example.COM ', name: undefined,
    });
    await expect(oauthService.exchange(callback.code, 'web')).resolves.toMatchObject({
      firstLogin: true, challengeId: expect.any(String), emailHint: 'u***@example.com',
    });
  });

  it.each([
    { aud: 'wrong-client' }, { nonce: 'wrong-nonce' }, { exp: 0 },
    { iss: 'https://attacker.example.test' },
    { email: undefined, preferred_username: 'not-an-email' },
  ])('rejects invalid Microsoft claims without creating an account: %j', async (claims) => {
    await expect(startMicrosoft({ sub: 'invalid-ms', email: 'invalid@example.test' }, claims))
      .rejects.toMatchObject({ code: 'OAUTH_IDENTITY_INVALID' });
    expect(await oauthRepository.findIdentity('microsoft', 'invalid-ms')).toBeUndefined();
  });

  it('does not merge Microsoft accounts by an unverified contact email', async () => {
    await userRepository.create('Existing', 'existing-ms@example.test', 'password-hash', true);
    await expect(startMicrosoft({ sub: 'unlinked-ms', email: 'existing-ms@example.test' }))
      .rejects.toMatchObject({ code: 'ACCOUNT_LINK_REQUIRED' });
  });

  it('does not issue password recovery for an unverified Microsoft contact', async () => {
    await startMicrosoft({ sub: 'recovery-ms', email: 'recovery-ms@example.test' });
    const create = vi.spyOn(otpService, 'create').mockResolvedValueOnce({
      challengeId: randomUUID(), emailHint: 'r***@example.test', expiresInSeconds: 300, resendAvailableInSeconds: 60,
    });
    try {
      await passwordResetService.request('recovery-ms@example.test');
      expect(create).toHaveBeenCalledWith({ purpose: 'password_reset', email: 'recovery-ms@example.test', userId: undefined });
    } finally { create.mockRestore(); }
  });

  it('rejects invalid provider audience and refuses implicit email account merging', async () => {
    await expect(startGoogle({ sub: 'bad-audience', email: 'bad-audience@example.test', aud: 'attacker-client' }))
      .rejects.toMatchObject({ code: 'OAUTH_IDENTITY_INVALID' });
    await userRepository.create('Existing User', 'existing@example.test', 'existing-password-hash', true);
    await expect(startGoogle({ sub: 'unlinked-google-subject', email: 'existing@example.test' }))
      .rejects.toMatchObject({ code: 'ACCOUNT_LINK_REQUIRED', status: 409 });
    expect(await oauthRepository.findIdentity('google', 'unlinked-google-subject')).toBeUndefined();
  });

  it('keeps a provider-only account from authenticating through password login', async () => {
    await userRepository.create('OAuth User', 'provider-only@example.test', 'provider-only-no-password', true);
    await expect(authService.login('provider-only@example.test', 'provider-only-no-password')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });
});
