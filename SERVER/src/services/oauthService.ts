import { createHash, createPublicKey, randomBytes, verify as verifySignature } from 'node:crypto';
import { env } from '../config/env.js';
import { database } from '../config/database.js';
import { userRepository, type UserRow } from '../repositories/userRepository.js';
import { oauthRepository, OAUTH_GRANT_TTL_MS, hashOAuthValue, type OAuthClient, type OAuthProvider } from '../repositories/oauthRepository.js';
import { otpService } from './otpService.js';
import { normalizeEmail, validEmail } from '../config/publicAuthPolicy.js';

const GOOGLE_REDIRECT = 'https://currencyai-5lac.onrender.com/auth/oauth/google/callback';
const MICROSOFT_REDIRECT = 'https://currencyai-5lac.onrender.com/auth/oauth/microsoft/callback';
const WEB_CALLBACK = 'https://currency-ai-six.vercel.app/auth/oauth/callback';
const MOBILE_CALLBACK = 'currencyai://auth/callback';
const GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const OAUTH_ONLY_PASSWORD = 'CURRENCyai_OAUTH_PROVIDER_ONLY_NO_PASSWORD';
type OAuthErrorCode = 'OAUTH_PROVIDER_UNAVAILABLE' | 'OAUTH_STATE_INVALID' | 'OAUTH_IDENTITY_INVALID' | 'ACCOUNT_LINK_REQUIRED' | 'OAUTH_EXCHANGE_INVALID';
function fail(code: OAuthErrorCode, status = 400): never {
  throw Object.assign(new Error(code), { code, status });
}
const sha256 = (value: string) => createHash('sha256').update(value).digest('base64url');
const jsonResponse = async (response: Response) => {
  const value: unknown = await response.json().catch(() => null);
  if (!response.ok || !value || typeof value !== 'object') throw new Error('PROVIDER_RESPONSE_INVALID');
  return value as Record<string, unknown>;
};
function config(provider: OAuthProvider) {
  if (provider === 'google') {
    if (!env.GOOGLE_OAUTH_CLIENT_ID || !env.GOOGLE_OAUTH_CLIENT_SECRET) fail('OAUTH_PROVIDER_UNAVAILABLE', 503);
    return {
      clientId: env.GOOGLE_OAUTH_CLIENT_ID,
      clientSecret: env.GOOGLE_OAUTH_CLIENT_SECRET,
      redirectUri: env.GOOGLE_OAUTH_REDIRECT_URI ?? GOOGLE_REDIRECT,
    };
  }
  if (!env.MICROSOFT_OAUTH_CLIENT_ID || !env.MICROSOFT_OAUTH_CLIENT_SECRET) fail('OAUTH_PROVIDER_UNAVAILABLE', 503);
  return {
    clientId: env.MICROSOFT_OAUTH_CLIENT_ID,
    clientSecret: env.MICROSOFT_OAUTH_CLIENT_SECRET,
    redirectUri: env.MICROSOFT_OAUTH_REDIRECT_URI ?? MICROSOFT_REDIRECT,
  };
}
function tenant() {
  const value = env.MICROSOFT_OAUTH_TENANT;
  return /^[0-9a-f-]{36}$/i.test(value) || value === 'common' || value === 'organizations' || value === 'consumers' ? value : 'common';
}
async function metadata(provider: OAuthProvider, tenantId = tenant()) {
  const url = provider === 'google'
    ? 'https://accounts.google.com/.well-known/openid-configuration'
    : `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/v2.0/.well-known/openid-configuration`;
  return jsonResponse(await fetch(url, { signal: AbortSignal.timeout(8000), cache: 'no-store' }));
}
type Jwk = { kid?: string; kty?: string; n?: string; e?: string; alg?: string; use?: string; [key: string]: unknown };
async function fetchJwks(uri: string) {
  if (!uri.startsWith('https://')) throw new Error('JWKS_URI_INVALID');
  const result = await jsonResponse(await fetch(uri, { signal: AbortSignal.timeout(8000), cache: 'no-store' }));
  if (!Array.isArray(result.keys)) throw new Error('JWKS_INVALID');
  return result.keys as Jwk[];
}
type IdentityClaims = {
  iss?: unknown; aud?: unknown; exp?: unknown; nbf?: unknown; iat?: unknown; nonce?: unknown;
  sub?: unknown; email?: unknown; email_verified?: unknown; preferred_username?: unknown; name?: unknown; tid?: unknown; azp?: unknown;
};
async function validateIdToken(provider: OAuthProvider, token: string, clientId: string, nonce: string): Promise<{ sub: string; email: string; name: string; emailVerified: boolean }> {
  const parts = token.split('.');
  if (parts.length !== 3) fail('OAUTH_IDENTITY_INVALID');
  let header: Record<string, unknown>, claims: IdentityClaims;
  try {
    header = JSON.parse(Buffer.from(parts[0]!, 'base64url').toString('utf8')) as Record<string, unknown>;
    claims = JSON.parse(Buffer.from(parts[1]!, 'base64url').toString('utf8')) as IdentityClaims;
  } catch { return fail('OAUTH_IDENTITY_INVALID'); }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || typeof claims.sub !== 'string' ||
      !claims.sub ||
      claims.nonce !== nonce || typeof claims.exp !== 'number' || claims.exp <= Date.now() / 1000 ||
      (typeof claims.nbf === 'number' && claims.nbf > Date.now() / 1000) ||
      typeof claims.iat !== 'number' || claims.iat > Date.now() / 1000 + 60) fail('OAUTH_IDENTITY_INVALID');
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(clientId) || (aud.length > 1 && claims.azp !== clientId)) fail('OAUTH_IDENTITY_INVALID');
  if (provider === 'google') {
    if (!GOOGLE_ISSUERS.has(String(claims.iss)) || claims.email_verified !== true ||
        typeof claims.email !== 'string' || typeof claims.name !== 'string') fail('OAUTH_IDENTITY_INVALID');
  } else {
    const tid = typeof claims.tid === 'string' ? claims.tid : '';
    if (!/^[0-9a-f-]{36}$/i.test(tid) || claims.iss !== `https://login.microsoftonline.com/${tid}/v2.0`) fail('OAUTH_IDENTITY_INVALID');
  }
  const discovered = await metadata(provider, provider === 'microsoft' ? String(claims.tid) : undefined);
  if (discovered.issuer !== claims.iss || typeof discovered.jwks_uri !== 'string') fail('OAUTH_IDENTITY_INVALID');
  const key = (await fetchJwks(discovered.jwks_uri)).find((candidate) => candidate.kid === header.kid && candidate.kty === 'RSA' && typeof candidate.n === 'string' && typeof candidate.e === 'string');
  if (!key) fail('OAUTH_IDENTITY_INVALID');
  const publicKey = createPublicKey({ key: key as never, format: 'jwk' });
  const valid = verifySignature('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), publicKey, Buffer.from(parts[2]!, 'base64url'));
  if (!valid) fail('OAUTH_IDENTITY_INVALID');
  // Microsoft authenticates the signed subject, not Google's email_verified claim.
  // Email-like username claims are contact hints only: never proof of mailbox ownership.
  const contact = typeof claims.email === 'string' && validEmail(claims.email) ? claims.email
    : provider === 'microsoft' && typeof claims.preferred_username === 'string' && validEmail(claims.preferred_username)
      ? claims.preferred_username : null;
  if (!contact) fail('OAUTH_IDENTITY_INVALID');
  return { sub: claims.sub, email: normalizeEmail(contact),
    name: typeof claims.name === 'string' ? claims.name : 'CurrencyAI user', emailVerified: provider === 'google' };
}
export const oauthService = {
  async start(provider: OAuthProvider, client: OAuthClient) {
    const current = config(provider);
    const expectedRedirect = provider === 'google' ? GOOGLE_REDIRECT : MICROSOFT_REDIRECT;
    if (current.redirectUri !== expectedRedirect) fail('OAUTH_PROVIDER_UNAVAILABLE', 503);
    const nonce = randomBytes(24).toString('base64url');
    const verifier = randomBytes(48).toString('base64url');
    const state = await oauthRepository.createState({ provider, client,
      redirectUri: client === 'web' ? WEB_CALLBACK : MOBILE_CALLBACK, nonce, codeVerifier: verifier });
    const discovered = await metadata(provider);
    if (typeof discovered.authorization_endpoint !== 'string' || !discovered.authorization_endpoint.startsWith('https://')) fail('OAUTH_PROVIDER_UNAVAILABLE', 503);
    const url = new URL(discovered.authorization_endpoint);
    url.search = new URLSearchParams({ client_id: current.clientId, redirect_uri: current.redirectUri,
      response_type: 'code', response_mode: 'query', scope: 'openid email profile', state, nonce,
      code_challenge: sha256(verifier), code_challenge_method: 'S256', prompt: 'select_account' }).toString();
    return url.toString();
  },
  async callback(provider: OAuthProvider, state: string, code: string) {
    const saved = await oauthRepository.consumeState(state);
    if (!saved || saved.provider !== provider) fail('OAUTH_STATE_INVALID');
    try {
      if (!code || code.length > 4096) fail('OAUTH_IDENTITY_INVALID');
      const current = config(provider);
      const discovered = await metadata(provider);
      if (typeof discovered.token_endpoint !== 'string' || !discovered.token_endpoint.startsWith('https://')) fail('OAUTH_PROVIDER_UNAVAILABLE', 503);
      const body = new URLSearchParams({ grant_type: 'authorization_code', code, client_id: current.clientId,
        client_secret: current.clientSecret, redirect_uri: current.redirectUri, code_verifier: saved.code_verifier });
      const tokenResponse = await jsonResponse(await fetch(discovered.token_endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body,
        signal: AbortSignal.timeout(12000), cache: 'no-store',
      }));
      if (typeof tokenResponse.id_token !== 'string') fail('OAUTH_IDENTITY_INVALID');
      const identity = await validateIdToken(provider, tokenResponse.id_token, current.clientId, saved.nonce);
      return { ...await databaseIdentityLogin(provider, identity, saved.client), redirectUri: saved.redirect_uri };
    } catch (error) {
      throw Object.assign(error instanceof Error ? error : new Error('OAUTH_PROVIDER_UNAVAILABLE'), { redirectUri: saved.redirect_uri });
    }
  },
  async exchange(code: string, client: OAuthClient) {
    const attempt = nextExchangeAttempt(hashOAuthValue(code));
    let outcome = 'invalid';
    let provider: OAuthProvider | 'unknown' = 'unknown';
    let grantAgeMs: number | null = null;
    try {
      const grantSession = await database.transaction(async () => {
        const result = await oauthRepository.consumeGrantDetailed(code, client);
        outcome = result.status;
        if (result.status !== 'success') {
          if (result.status === 'client_mismatch' || result.status === 'consumed' || result.status === 'expired') {
            provider = result.provider;
            grantAgeMs = Math.max(0, Date.now() - result.createdAt);
          }
          return undefined;
        }
        provider = result.grant.provider;
        grantAgeMs = Math.max(0, Date.now() - result.grant.created_at);
        const user = await userRepository.findById(result.grant.user_id);
        if (!user) fail('OAUTH_EXCHANGE_INVALID');
        const issued = {
          user,
          firstLogin: Boolean(result.grant.first_login),
        };
        outcome = 'success';
        return issued;
      });
      if (!grantSession) {
        fail('OAUTH_EXCHANGE_INVALID');
      }
      let challenge;
      try {
        challenge = await otpService.create({
          purpose: 'login',
          email: grantSession.user.email,
          userId: grantSession.user.id,
        });
      } catch (error) {
        outcome = 'second_factor_delivery_failure';
        throw error;
      }
      console.info('[CurrencyAI OAuth] exchange', { provider, client, grantAgeMs, exchangeAttempt: attempt, outcome: 'second_factor_challenge' });
      return { ...challenge, firstLogin: grantSession.firstLogin };
    } catch (error) {
      if ((error as { code?: string }).code === 'OAUTH_EXCHANGE_INVALID') {
        if (outcome === 'success') outcome = 'session_failure';
        console.info('[CurrencyAI OAuth] exchange', { provider, client, grantAgeMs, exchangeAttempt: attempt, outcome });
        throw error;
      }
      // Any session/database failure rolls the grant consumption back with this transaction.
      console.info('[CurrencyAI OAuth] exchange', { provider, client, grantAgeMs, exchangeAttempt: attempt, outcome });
      throw error;
    }
  },
};

const exchangeAttempts = new Map<string, { count: number; seenAt: number }>();
function nextExchangeAttempt(hash: string) {
  const now = Date.now();
  for (const [key, value] of exchangeAttempts) if (now - value.seenAt > OAUTH_GRANT_TTL_MS * 2) exchangeAttempts.delete(key);
  const count = (exchangeAttempts.get(hash)?.count ?? 0) + 1;
  exchangeAttempts.set(hash, { count, seenAt: now });
  return count;
}

async function databaseIdentityLogin(provider: OAuthProvider, identity: { sub: string; email: string; name: string; emailVerified: boolean }, client: OAuthClient) {
  const result = await database.transaction(async () => {
    const linked = await oauthRepository.findIdentity(provider, identity.sub);
    let user: UserRow | undefined;
    let firstLogin = false;
    if (linked) user = await userRepository.findById(linked.user_id);
    else {
      if (await userRepository.findByEmail(identity.email)) fail('ACCOUNT_LINK_REQUIRED', 409);
      try {
        user = await userRepository.create(identity.name.slice(0, 80) || 'CurrencyAI user', identity.email,
          OAUTH_ONLY_PASSWORD, identity.emailVerified);
        firstLogin = true;
      } catch (error) {
        if (/users_email|unique|23505|SQLITE_CONSTRAINT/i.test(String(error))) fail('ACCOUNT_LINK_REQUIRED', 409);
        throw error;
      }
      try {
        await oauthRepository.linkIdentity({ userId: user.id, provider, subject: identity.sub, email: identity.email, emailVerified: identity.emailVerified });
      } catch {
        throw Object.assign(new Error('OAuth identity could not be linked safely.'), { code: 'OAUTH_IDENTITY_INVALID', status: 409 });
      }
    }
    if (!user) fail('OAUTH_IDENTITY_INVALID');
    const grant = await oauthRepository.createGrant(user.id, client, firstLogin, provider);
    return { redirectUri: client === 'web' ? WEB_CALLBACK : MOBILE_CALLBACK, code: grant };
  });
  console.info('[CurrencyAI OAuth] grant created', { provider, client, ttlMs: OAUTH_GRANT_TTL_MS });
  return result;
}
