import request from 'supertest'; import { describe, expect, it } from 'vitest'; import { createApp } from '../src/app/createApp.js';
const app = createApp();
describe('CurrencyAI API', () => {
  it('has a health endpoint', async () => { const r = await request(app).get('/health'); expect(r.status).toBe(200); expect(r.body).toEqual({ status: 'ok', service: 'CurrencyAI API' }); });
  it('supports email/password signup and authenticated profile', async () => { const signup = await request(app).post('/auth/signup').send({ name: 'Test User', email: 'test@example.com', password: 'verysecure123' }); expect(signup.status).toBe(201); const me = await request(app).get('/auth/me').set('Authorization', `Bearer ${signup.body.token}`); expect(me.body.user.email).toBe('test@example.com'); expect(me.body.user.password).toBeUndefined(); });
  it('does not pretend Gemini is the primary classifier', async () => { const login = await request(app).post('/auth/login').send({ email: 'test@example.com', password: 'verysecure123' }); const r = await request(app).post('/analysis/image').set('Authorization', `Bearer ${login.body.token}`).send({ imageBase64: 'a'.repeat(200) }); expect(r.status).toBe(503); expect(r.body.code).toBe('PRIMARY_MODEL_UNAVAILABLE'); });
});
