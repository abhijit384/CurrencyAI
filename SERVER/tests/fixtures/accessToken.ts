import jwt from 'jsonwebtoken';
import { db } from '../../src/config/database.js';
import { env } from '../../src/config/env.js';
/** Recognition route fixtures represent real database users under session revocation. */
export function accessToken(id: string) {
  db.prepare(
    'INSERT OR IGNORE INTO users (id,name,email,password_hash,created_at,email_verified_at) VALUES (?,?,?,?,?,?)',
  ).run(
    id,
    'Route Test User',
    `${id}@example.com`,
    '!fixture-cannot-log-in',
    new Date().toISOString(),
    new Date().toISOString(),
  );
  return jwt.sign({ sub: id, type: 'access' }, env.AUTH_SECRET, {
    issuer: 'currencyai-api',
    expiresIn: '1h',
  });
}
