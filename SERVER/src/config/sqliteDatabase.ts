import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { env } from './env.js';
const path = env.DATABASE_URL === ':memory:' ? ':memory:' : resolve(env.DATABASE_URL);
if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
export const db = new DatabaseSync(path);
db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL, phone_number TEXT, date_of_birth TEXT);
CREATE TABLE IF NOT EXISTS settings (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, json TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS history (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL, denomination TEXT, confidence_level TEXT, ml_result TEXT, ocr_result TEXT, gemini_result TEXT, image_quality TEXT, status TEXT NOT NULL, visual_assistance TEXT, model_version TEXT, prediction_mode TEXT NOT NULL);`);
const userColumns = db.prepare('PRAGMA table_info(users)').all() as unknown as { name: string }[];
if (!userColumns.some((column) => column.name === 'phone_number'))
  db.exec('ALTER TABLE users ADD COLUMN phone_number TEXT');
if (!userColumns.some((column) => column.name === 'date_of_birth'))
  db.exec('ALTER TABLE users ADD COLUMN date_of_birth TEXT');
if (!userColumns.some((column) => column.name === 'email_verified_at'))
  db.exec('ALTER TABLE users ADD COLUMN email_verified_at TEXT');
if (!userColumns.some((column) => column.name === 'token_version'))
  db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0');
db.exec(`CREATE TABLE IF NOT EXISTS otp_challenges (
  id TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('signup','login')),
  email TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  pending_name TEXT,
  pending_password_hash TEXT,
  pending_phone_number TEXT,
  pending_date_of_birth TEXT,
  otp_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  resend_available_at INTEGER NOT NULL,
  attempts_remaining INTEGER NOT NULL,
  resend_count INTEGER NOT NULL DEFAULT 0,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS otp_challenges_email_purpose ON otp_challenges(email, purpose, created_at);`);

db.exec(`CREATE TABLE IF NOT EXISTS account_deletion_challenges (
  id TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose = 'account_deletion'),
  email TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pending_name TEXT,
  pending_password_hash TEXT,
  pending_phone_number TEXT,
  pending_date_of_birth TEXT,
  otp_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  resend_available_at INTEGER NOT NULL,
  attempts_remaining INTEGER NOT NULL,
  resend_count INTEGER NOT NULL DEFAULT 0,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS account_deletion_challenges_user_created ON account_deletion_challenges(user_id, created_at);`);

// Separate reset storage preserves the existing signup/login CHECK constraint and data.
db.exec(`CREATE TABLE IF NOT EXISTS password_reset_challenges (
  id TEXT PRIMARY KEY, purpose TEXT NOT NULL CHECK (purpose = 'password_reset'), email TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE, pending_name TEXT, pending_password_hash TEXT,
  pending_phone_number TEXT, pending_date_of_birth TEXT,
  otp_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, resend_available_at INTEGER NOT NULL,
  attempts_remaining INTEGER NOT NULL, resend_count INTEGER NOT NULL DEFAULT 0,
  consumed_at INTEGER, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reset_challenges_email ON password_reset_challenges(email, created_at);
CREATE TABLE IF NOT EXISTS password_reset_grants (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_version INTEGER NOT NULL, expires_at INTEGER NOT NULL, consumed_at INTEGER
);`);
const otpColumns = db.prepare('PRAGMA table_info(otp_challenges)').all() as unknown as { name: string }[];
if (!otpColumns.some((column) => column.name === 'pending_phone_number'))
  db.exec('ALTER TABLE otp_challenges ADD COLUMN pending_phone_number TEXT');
if (!otpColumns.some((column) => column.name === 'pending_date_of_birth'))
  db.exec('ALTER TABLE otp_challenges ADD COLUMN pending_date_of_birth TEXT');
const resetColumns = db.prepare('PRAGMA table_info(password_reset_challenges)').all() as unknown as { name: string }[];
if (!resetColumns.some((column) => column.name === 'pending_phone_number'))
  db.exec('ALTER TABLE password_reset_challenges ADD COLUMN pending_phone_number TEXT');
if (!resetColumns.some((column) => column.name === 'pending_date_of_birth'))
  db.exec('ALTER TABLE password_reset_challenges ADD COLUMN pending_date_of_birth TEXT');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_phone_number_unique ON users(phone_number) WHERE phone_number IS NOT NULL');
db.exec(`CREATE TABLE IF NOT EXISTS auth_identities (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider IN ('google','microsoft')), provider_subject TEXT NOT NULL,
  provider_email TEXT NOT NULL, provider_email_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(provider, provider_subject)
);
CREATE INDEX IF NOT EXISTS auth_identities_user ON auth_identities(user_id);
CREATE TABLE IF NOT EXISTS oauth_states (
  state_hash TEXT PRIMARY KEY, provider TEXT NOT NULL CHECK(provider IN ('google','microsoft')),
  client TEXT NOT NULL CHECK(client IN ('web','mobile')), redirect_uri TEXT NOT NULL,
  nonce TEXT NOT NULL, code_verifier TEXT NOT NULL, expires_at INTEGER NOT NULL, consumed_at INTEGER
);
CREATE TABLE IF NOT EXISTS oauth_login_grants (
  code_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client TEXT NOT NULL CHECK(client IN ('web','mobile')), first_login INTEGER NOT NULL DEFAULT 0,
  provider TEXT NOT NULL DEFAULT 'google' CHECK(provider IN ('google','microsoft')),
  created_at INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL, consumed_at INTEGER
);`);
const grantColumns = db.prepare('PRAGMA table_info(oauth_login_grants)').all() as unknown as { name: string }[];
if (!grantColumns.some((column) => column.name === 'provider'))
  db.exec("ALTER TABLE oauth_login_grants ADD COLUMN provider TEXT NOT NULL DEFAULT 'google' CHECK(provider IN ('google','microsoft'))");
if (!grantColumns.some((column) => column.name === 'created_at'))
  db.exec('ALTER TABLE oauth_login_grants ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0');
