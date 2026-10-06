import { describe, expect, it, afterEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { database } from '../src/config/database.js';
import { parseEnvironment, env } from '../src/config/env.js';
import { createApp } from '../src/app/createApp.js';
const production = { NODE_ENV: 'production', AUTH_SECRET: 'fixture-private-secret-at-least-32-characters',
  DATABASE_URL: 'postgresql://fixture:fixture@db.example.com/currencyai?sslmode=require',
  BREVO_API_KEY: 'fixture-api-key', EMAIL_FROM: 'verified@example.com', GEMINI_API_KEY: 'fixture-gemini-key', GEMINI_MODEL: 'existing-model',
  CORS_ORIGINS: 'https://currencyai.example.com' };
const saved = { NODE_ENV: env.NODE_ENV, CORS_ORIGINS: env.CORS_ORIGINS };
afterEach(() => { Object.assign(env, saved); vi.restoreAllMocks(); });
describe('cloud environment and CORS', () => {
  it('accepts production PostgreSQL/Brevo config and keeps model choices', () => {
    const e = parseEnvironment({ ...production, GEMINI_SECURITY_MODEL: 'existing-security-model' });
    expect(e.GEMINI_MODEL).toBe('existing-model'); expect(e.GEMINI_SECURITY_MODEL).toBe('existing-security-model');
    expect(e.PORT).toBe(5000); expect(e.HOST).toBe('0.0.0.0');
  });
  it.each([
    { DATABASE_URL: './data/local.sqlite' }, { DATABASE_URL: 'postgresql://fixture:fixture@db.example.com/db?sslmode=disable' },
    { AUTH_SECRET: undefined }, { EMAIL_PROVIDER: 'smtp' }, { BREVO_API_KEY: '' }, { EMAIL_FROM: 'Name <verified@example.com>' },
    { HOST: '127.0.0.1' }, { CORS_ORIGINS: '*' }, { CORS_ORIGINS: 'http://localhost:3000' }, { CORS_ORIGINS: 'https://site.example.com/path' },
  ])('rejects unsafe production configuration without values in errors', override => {
    expect(() => parseEnvironment({ ...production, ...override })).toThrow();
    try { parseEnvironment({ ...production, ...override }); } catch (e) {
      expect(String(e)).not.toContain('fixture-api-key'); expect(String(e)).not.toContain('fixture-private-secret');
    }
  });
  it('does not misreport a transient database outage as an invalid session', async () => {
    const token = jwt.sign({ sub: 'fixture', type: 'access' }, env.AUTH_SECRET, { issuer: 'currencyai-api' });
    vi.spyOn(database, 'get').mockRejectedValueOnce(Object.assign(new Error('Temporary database error'), { status: 503, code: 'DATABASE_UNAVAILABLE' }));
    const response = await request(createApp()).get('/auth/me').set('Authorization', 'Bearer ' + token);
    expect(response.status).toBe(503); expect(response.body.code).toBe('DATABASE_UNAVAILABLE');
  });
  it('accepts Render-assigned port and local SQLite development', () => {
    expect(parseEnvironment({ ...production, PORT: '10000' }).PORT).toBe(10000);
    expect(parseEnvironment({ NODE_ENV: 'development' }).DATABASE_URL).toContain('sqlite');
  });
  it('only permits the configured browser origin in production, with no wildcard credentials', async () => {
    env.NODE_ENV = 'production'; env.CORS_ORIGINS = production.CORS_ORIGINS;
    const app = createApp();
    for (const origin of ['https://evil.example.com', 'http://localhost:3000']) {
      const res = await request(app).get('/health').set('Origin', origin);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    }
    const ok = await request(app).get('/health').set('Origin', production.CORS_ORIGINS);
    expect(ok.headers['access-control-allow-origin']).toBe(production.CORS_ORIGINS);
    expect(ok.headers['access-control-allow-credentials']).toBeUndefined();
    expect((await request(app).get('/health')).body).toEqual({ status: 'ok' });
  });
});
