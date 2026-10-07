import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { database } from '../config/database.js';

export type OAuthProvider = 'google' | 'microsoft';
export type OAuthClient = 'web' | 'mobile';
export const OAUTH_GRANT_TTL_MS = 5 * 60_000;
export const hashOAuthValue = (value: string) => createHash('sha256').update(value).digest('hex');
const opaque = () => randomBytes(32).toString('base64url');

export const oauthRepository = {
  async createState(input: {
    provider: OAuthProvider;
    client: OAuthClient;
    redirectUri: string;
    nonce: string;
    codeVerifier: string;
  }) {
    const state = opaque();
    await database.run(
      'INSERT INTO oauth_states (state_hash,provider,client,redirect_uri,nonce,code_verifier,expires_at,consumed_at) VALUES (?,?,?,?,?,?,?,NULL)',
      hashOAuthValue(state), input.provider, input.client, input.redirectUri, input.nonce,
      input.codeVerifier, Date.now() + 10 * 60_000,
    );
    return state;
  },
  async consumeState(state: string) {
    return database.transaction(async () => {
      const hash = hashOAuthValue(state);
      const row = await database.get<{
        provider: OAuthProvider; client: OAuthClient; redirect_uri: string; nonce: string;
        code_verifier: string; expires_at: number; consumed_at: number | null;
      }>('SELECT * FROM oauth_states WHERE state_hash = ?', hash);
      if (!row || row.consumed_at !== null || row.expires_at <= Date.now()) return undefined;
      const changed = await database.run(
        'UPDATE oauth_states SET consumed_at = ? WHERE state_hash = ? AND consumed_at IS NULL AND expires_at > ?',
        Date.now(), hash, Date.now(),
      );
      return changed === 1 ? row : undefined;
    });
  },
  async findIdentity(provider: OAuthProvider, subject: string) {
    return database.get<{ user_id: string }>(
      'SELECT user_id FROM auth_identities WHERE provider = ? AND provider_subject = ?', provider, subject,
    );
  },
  async linkIdentity(input: {
    userId: string; provider: OAuthProvider; subject: string; email: string; emailVerified: boolean;
  }) {
    const now = new Date().toISOString();
    await database.run(
      'INSERT INTO auth_identities (id,user_id,provider,provider_subject,provider_email,provider_email_verified,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)',
      randomUUID(), input.userId, input.provider, input.subject, input.email,
      input.emailVerified ? 1 : 0, now, now,
    );
  },
  async createGrant(userId: string, client: OAuthClient, firstLogin: boolean, provider: OAuthProvider = 'google') {
    const code = opaque();
    const createdAt = Date.now();
    await database.run(
      'INSERT INTO oauth_login_grants (code_hash,user_id,client,first_login,provider,created_at,expires_at,consumed_at) VALUES (?,?,?,?,?,?,?,NULL)',
      hashOAuthValue(code), userId, client, firstLogin ? 1 : 0, provider, createdAt, createdAt + OAUTH_GRANT_TTL_MS,
    );
    return code;
  },
  async consumeGrant(code: string, client: OAuthClient) {
    const result = await this.consumeGrantDetailed(code, client);
    return result.status === 'success' ? result.grant : undefined;
  },
  async consumeGrantDetailed(code: string, client: OAuthClient) {
    return database.transaction(async () => {
      const hash = hashOAuthValue(code);
      const row = await database.get<{ user_id: string; client: OAuthClient; first_login: number; provider: OAuthProvider; created_at: number; expires_at: number; consumed_at: number | null }>(
        'SELECT * FROM oauth_login_grants WHERE code_hash = ?', hash,
      );
      if (!row) return { status: 'invalid' as const };
      if (row.client !== client) return { status: 'client_mismatch' as const, provider: row.provider, createdAt: row.created_at };
      if (row.consumed_at !== null) return { status: 'consumed' as const, provider: row.provider, createdAt: row.created_at };
      if (row.expires_at <= Date.now()) return { status: 'expired' as const, provider: row.provider, createdAt: row.created_at };
      const changed = await database.run(
        'UPDATE oauth_login_grants SET consumed_at = ? WHERE code_hash = ? AND client = ? AND consumed_at IS NULL AND expires_at > ?',
        Date.now(), hash, client, Date.now(),
      );
      if (changed === 1) return { status: 'success' as const, grant: row };
      const current = await database.get<{ provider: OAuthProvider; created_at: number; expires_at: number; consumed_at: number | null }>(
        'SELECT provider,created_at,expires_at,consumed_at FROM oauth_login_grants WHERE code_hash = ?', hash,
      );
      if (!current) return { status: 'invalid' as const };
      if (current.expires_at <= Date.now()) return { status: 'expired' as const, provider: current.provider, createdAt: current.created_at };
      return { status: 'consumed' as const, provider: current.provider, createdAt: current.created_at };
    });
  },
};
