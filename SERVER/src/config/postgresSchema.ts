import type { Pool } from 'pg';
export const POSTGRES_SCHEMA = `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL, email_verified_at TEXT, token_version INTEGER NOT NULL DEFAULT 0, phone_number TEXT, date_of_birth TEXT);
CREATE TABLE IF NOT EXISTS settings (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, json TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS history (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL, denomination TEXT, confidence_level TEXT, ml_result TEXT, ocr_result TEXT, gemini_result TEXT, image_quality TEXT, status TEXT NOT NULL, visual_assistance TEXT, model_version TEXT, prediction_mode TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS otp_challenges (
  id TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('signup','login')),
  email TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  pending_name TEXT,
  pending_password_hash TEXT,
  pending_phone_number TEXT,
  pending_date_of_birth TEXT,
  otp_hash TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  resend_available_at BIGINT NOT NULL,
  attempts_remaining INTEGER NOT NULL,
  resend_count INTEGER NOT NULL DEFAULT 0,
  consumed_at BIGINT,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS otp_challenges_email_purpose ON otp_challenges(email, purpose, created_at);
CREATE TABLE IF NOT EXISTS account_deletion_challenges (
  id TEXT PRIMARY KEY, purpose TEXT NOT NULL CHECK (purpose = 'account_deletion'),
  email TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pending_name TEXT, pending_password_hash TEXT, pending_phone_number TEXT, pending_date_of_birth TEXT,
  otp_hash TEXT NOT NULL, expires_at BIGINT NOT NULL, resend_available_at BIGINT NOT NULL,
  attempts_remaining INTEGER NOT NULL, resend_count INTEGER NOT NULL DEFAULT 0,
  consumed_at BIGINT, created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS account_deletion_challenges_user_created ON account_deletion_challenges(user_id, created_at);
CREATE TABLE IF NOT EXISTS password_reset_challenges (
  id TEXT PRIMARY KEY, purpose TEXT NOT NULL CHECK (purpose = 'password_reset'), email TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE, pending_name TEXT, pending_password_hash TEXT,
  pending_phone_number TEXT, pending_date_of_birth TEXT,
  otp_hash TEXT NOT NULL, expires_at BIGINT NOT NULL, resend_available_at BIGINT NOT NULL,
  attempts_remaining INTEGER NOT NULL, resend_count INTEGER NOT NULL DEFAULT 0,
  consumed_at BIGINT, created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS reset_challenges_email ON password_reset_challenges(email, created_at);
CREATE TABLE IF NOT EXISTS password_reset_grants (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_version INTEGER NOT NULL, expires_at BIGINT NOT NULL, consumed_at BIGINT
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_number TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS date_of_birth TEXT;
ALTER TABLE otp_challenges ADD COLUMN IF NOT EXISTS pending_phone_number TEXT;
ALTER TABLE otp_challenges ADD COLUMN IF NOT EXISTS pending_date_of_birth TEXT;
ALTER TABLE password_reset_challenges ADD COLUMN IF NOT EXISTS pending_phone_number TEXT;
ALTER TABLE password_reset_challenges ADD COLUMN IF NOT EXISTS pending_date_of_birth TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_phone_number_unique ON users(phone_number) WHERE phone_number IS NOT NULL;
CREATE TABLE IF NOT EXISTS auth_identities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google','microsoft')),
  provider_subject TEXT NOT NULL,
  provider_email TEXT NOT NULL,
  provider_email_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(provider, provider_subject)
);
CREATE INDEX IF NOT EXISTS auth_identities_user ON auth_identities(user_id);
CREATE TABLE IF NOT EXISTS oauth_states (
  state_hash TEXT PRIMARY KEY, provider TEXT NOT NULL CHECK(provider IN ('google','microsoft')),
  client TEXT NOT NULL CHECK(client IN ('web','mobile')), redirect_uri TEXT NOT NULL,
  nonce TEXT NOT NULL, code_verifier TEXT NOT NULL, expires_at BIGINT NOT NULL, consumed_at BIGINT
);
CREATE TABLE IF NOT EXISTS oauth_login_grants (
  code_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client TEXT NOT NULL CHECK(client IN ('web','mobile')), first_login INTEGER NOT NULL DEFAULT 0,
  provider TEXT NOT NULL DEFAULT 'google' CHECK(provider IN ('google','microsoft')),
  created_at BIGINT NOT NULL DEFAULT 0, expires_at BIGINT NOT NULL, consumed_at BIGINT
);
ALTER TABLE oauth_login_grants ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'google' CHECK(provider IN ('google','microsoft'));
ALTER TABLE oauth_login_grants ADD COLUMN IF NOT EXISTS created_at BIGINT NOT NULL DEFAULT 0;`;
/** Additive, transactional initialization. Never drops tables or overwrites user data. */
export async function migratePostgres(pool: Pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(73194021)');
    await client.query(POSTGRES_SCHEMA);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
