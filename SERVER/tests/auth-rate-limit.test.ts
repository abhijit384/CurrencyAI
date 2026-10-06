import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { authRateLimit } from '../src/middleware/authRateLimit.js';
describe('authentication request protection', () => {
  it('limits an IP before route execution and supplies a retry window', async () => {
    const app = express();
    let executed = 0;
    app.post('/auth', authRateLimit(2), (_req, res) => {
      executed++;
      res.json({ ok: true });
    });
    expect((await request(app).post('/auth')).status).toBe(200);
    expect((await request(app).post('/auth')).status).toBe(200);
    const limited = await request(app).post('/auth');
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('AUTH_RATE_LIMIT');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(executed).toBe(2);
  });
});
