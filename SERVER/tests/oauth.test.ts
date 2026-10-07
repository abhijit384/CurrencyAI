import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateKeyPairSync, sign } from 'node:crypto';
import { database, db } from '../src/config/database.js';
import { oauthRepository } from '../src/repositories/oauthRepository.js';
import { userRepository } from '../src/repositories/userRepository.js';
import { authService } from '../src/services/authService.js';
import { oauthService } from '../src/services/oauthService.js';
import { env } from '../src/config/env.js';

afterAll(async () => { await database.close(); });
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

describe('server-mediated OAuth storage and exchange', () => {
  beforeEach(() => {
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
    expect(result.user.email).toBe(user.email);
    expect(result.token).toBeTruthy();
    expect(Object.keys(result).sort()).toEqual(['firstLogin', 'token', 'user']);
    await expect(oauthService.exchange(code, 'mobile')).rejects.toMatchObject({ code: 'OAUTH_EXCHANGE_INVALID' });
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
    expect(firstSession.user.email).toBe('verified@example.test');
    const returning = await startGoogle({ sub: 'google-subject-1', email: 'verified@example.test' });
    const returningSession = await oauthService.exchange(returning.code, 'web');
    expect(returningSession.firstLogin).toBe(false);
    expect(returningSession.user.id).toBe(firstSession.user.id);
    expect(Object.keys(returningSession).sort()).toEqual(['firstLogin', 'token', 'user']);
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
