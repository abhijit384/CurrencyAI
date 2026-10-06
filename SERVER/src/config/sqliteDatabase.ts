import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { env } from './env.js';
const path = env.DATABASE_URL === ':memory:' ? ':memory:' : resolve(env.DATABASE_URL);
if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
export const db = new DatabaseSync(path);
db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, json TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS history (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL, denomination TEXT, confidence_level TEXT, ml_result TEXT, ocr_result TEXT, gemini_result TEXT, image_quality TEXT, status TEXT NOT NULL, visual_assistance TEXT, model_version TEXT, prediction_mode TEXT NOT NULL);`);
const userColumns = db.prepare('PRAGMA table_info(users)').all() as unknown as { name: string }[];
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
  otp_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  resend_available_at INTEGER NOT NULL,
  attempts_remaining INTEGER NOT NULL,
  resend_count INTEGER NOT NULL DEFAULT 0,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS otp_challenges_email_purpose ON otp_challenges(email, purpose, created_at);`);

// Separate reset storage preserves the existing signup/login CHECK constraint and data.
db.exec(`CREATE TABLE IF NOT EXISTS password_reset_challenges (
  id TEXT PRIMARY KEY, purpose TEXT NOT NULL CHECK (purpose = 'password_reset'), email TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE, pending_name TEXT, pending_password_hash TEXT,
  otp_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, resend_available_at INTEGER NOT NULL,
  attempts_remaining INTEGER NOT NULL, resend_count INTEGER NOT NULL DEFAULT 0,
  consumed_at INTEGER, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reset_challenges_email ON password_reset_challenges(email, created_at);
CREATE TABLE IF NOT EXISTS password_reset_grants (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_version INTEGER NOT NULL, expires_at INTEGER NOT NULL, consumed_at INTEGER
);`);
