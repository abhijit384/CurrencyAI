import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app/createApp.js';
import { db } from '../src/config/database.js';
import { emailService, type OtpEmail } from '../src/services/emailService.js';
import { userRepository } from '../src/repositories/userRepository.js';
import { hashPassword } from '../src/services/passwordHash.js';

const app = createApp();
const delivered: OtpEmail[] = [];
const uniqueEmail = (label: string) =>
  `${label}.${Date.now()}.${Math.random().toString(16).slice(2)}@example.com`;
let phoneSequence = 0;
const profileFor = (email: string) => {
  const digits = String(++phoneSequence).padStart(9, '0');
  return { phoneNumber: `9${digits}`, dateOfBirth: '1990-01-01' };
};
const latestCode = (email: string, purpose: OtpEmail['purpose']) =>
  delivered.findLast((item) => item.to === email && item.purpose === purpose)?.code;

beforeAll(() =>
  emailService.setDeliveryForTests(async (message) => {
    delivered.push(message);
  }),
);
afterAll(() => emailService.setDeliveryForTests(null));

async function verifiedSignup(email: string) {
  const start = await request(app)
    .post('/auth/signup')
    .send({ name: 'Test User', email, password: 'verysecure123', ...profileFor(email) });
  const code = latestCode(email, 'signup');
  expect(start.status).toBe(202);
  expect(code).toMatch(/^\d{6}$/);
  expect(start.body.token).toBeUndefined();
  return request(app)
    .post('/auth/signup/verify-otp')
    .send({ challengeId: start.body.challengeId, code });
}

describe('CurrencyAI API', () => {
  it('has a health endpoint', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('requires signup OTP before creating a session and rejects one-time reuse', async () => {
    const email = uniqueEmail('signup');
    const result = await verifiedSignup(email);
    expect(result.status).toBe(201);
    expect(result.body.user.email).toBe(email);
    expect(result.body.user.emailVerified).toBe(true);
    expect(result.body.token).toBeTypeOf('string');
    const challenge = db
      .prepare('SELECT id FROM otp_challenges WHERE email = ? ORDER BY created_at DESC')
      .get(email) as unknown as { id: string };
    const reused = await request(app)
      .post('/auth/signup/verify-otp')
      .send({ challengeId: challenge.id, code: latestCode(email, 'signup') });
    expect(reused.status).toBe(400);
  });

  it('rejects wrong and expired signup OTPs', async () => {
    const email = uniqueEmail('signup-expired');
    const start = await request(app)
      .post('/auth/signup')
      .send({ name: 'Expiry Test', email, password: 'verysecure123', ...profileFor(email) });
    const wrong = await request(app)
      .post('/auth/signup/verify-otp')
      .send({ challengeId: start.body.challengeId, code: '111111' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.code).toBe('OTP_INVALID');
    db.prepare('UPDATE otp_challenges SET expires_at = 0 WHERE id = ?').run(start.body.challengeId);
    const expired = await request(app)
      .post('/auth/signup/verify-otp')
      .send({ challengeId: start.body.challengeId, code: latestCode(email, 'signup') });
    expect(expired.status).toBe(410);
    expect(expired.body.code).toBe('OTP_EXPIRED');
  });

  it('rotates OTP on resend and enforces cooldown', async () => {
    const email = uniqueEmail('resend');
    const start = await request(app)
      .post('/auth/signup')
      .send({ name: 'Resend Test', email, password: 'verysecure123', ...profileFor(email) });
    const first = latestCode(email, 'signup');
    const limited = await request(app)
      .post('/auth/otp/resend')
      .send({ challengeId: start.body.challengeId });
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('OTP_RESEND_COOLDOWN');
    db.prepare('UPDATE otp_challenges SET resend_available_at = 0 WHERE id = ?').run(
      start.body.challengeId,
    );
    const resent = await request(app)
      .post('/auth/otp/resend')
      .send({ challengeId: start.body.challengeId });
    const second = latestCode(email, 'signup');
    expect(resent.status).toBe(200);
    expect(second).not.toBe(first);
    const oldCode = await request(app)
      .post('/auth/signup/verify-otp')
      .send({ challengeId: start.body.challengeId, code: first });
    expect(oldCode.status).toBe(400);
    const verified = await request(app)
      .post('/auth/signup/verify-otp')
      .send({ challengeId: start.body.challengeId, code: second });
    expect(verified.status).toBe(201);
  });

  it('rate limits repeated OTP resends', async () => {
    const email = uniqueEmail('resend-limit');
    const start = await request(app)
      .post('/auth/signup')
      .send({ name: 'Resend Limit', email, password: 'verysecure123', ...profileFor(email) });
    for (let index = 0; index < 3; index += 1) {
      db.prepare('UPDATE otp_challenges SET resend_available_at = 0 WHERE id = ?').run(
        start.body.challengeId,
      );
      const response = await request(app)
        .post('/auth/otp/resend')
        .send({ challengeId: start.body.challengeId });
      expect(response.status).toBe(200);
    }
    db.prepare('UPDATE otp_challenges SET resend_available_at = 0 WHERE id = ?').run(
      start.body.challengeId,
    );
    const limited = await request(app)
      .post('/auth/otp/resend')
      .send({ challengeId: start.body.challengeId });
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('OTP_RESEND_LIMIT');
  });

  it('does not send login OTP for a wrong password and verifies a correct login OTP', async () => {
    const email = uniqueEmail('login');
    await verifiedSignup(email);
    const count = delivered.length;
    const wrongPassword = await request(app)
      .post('/auth/login')
      .send({ email, password: 'wrong-password' });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.code).toBe('INVALID_CREDENTIALS');
    expect(delivered).toHaveLength(count);
    const start = await request(app).post('/auth/login').send({ email, password: 'verysecure123' });
    expect(start.status).toBe(202);
    expect(start.body.token).toBeUndefined();
    const wrongOtp = await request(app)
      .post('/auth/login/verify-otp')
      .send({ challengeId: start.body.challengeId, code: '222222' });
    expect(wrongOtp.status).toBe(400);
    const verified = await request(app)
      .post('/auth/login/verify-otp')
      .send({ challengeId: start.body.challengeId, code: latestCode(email, 'login') });
    expect(verified.status).toBe(200);
    expect(verified.body.token).toBeTypeOf('string');
    const me = await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${verified.body.token}`);
    expect(me.body.user.email).toBe(email);
  });

  it('asks legacy users for missing profile details once and saves them after email verification', async () => {
    const email = uniqueEmail('legacy-profile');
    await userRepository.create('Legacy User', email, await hashPassword('verysecure123'), true);
    const missing = await request(app).post('/auth/login').send({ email, password: 'verysecure123' });
    expect(missing.status).toBe(428);
    expect(missing.body.code).toBe('PROFILE_DETAILS_REQUIRED');

    const profile = { phoneNumber: '+91 9876543210', dateOfBirth: '1990-01-01' };
    const start = await request(app).post('/auth/login').send({ email, password: 'verysecure123', ...profile });
    expect(start.status).toBe(202);
    const verified = await request(app).post('/auth/login/verify-otp').send({
      challengeId: start.body.challengeId,
      code: latestCode(email, 'login'),
    });
    expect(verified.status).toBe(200);
    expect(verified.body.user).toMatchObject({ phoneNumber: '+919876543210', dateOfBirth: '1990-01-01' });
  });

  it('requests only the missing legacy field and preserves the field already on the account', async () => {
    const email = uniqueEmail('legacy-partial-profile');
    await userRepository.create('Legacy Partial', email, await hashPassword('verysecure123'), true, '+919812345678', null);
    const missing = await request(app).post('/auth/login').send({ email, password: 'verysecure123' });
    expect(missing.status).toBe(428);
    expect(missing.body.details.missingFields).toEqual(['dateOfBirth']);

    const start = await request(app).post('/auth/login').send({ email, password: 'verysecure123', dateOfBirth: '1985-05-15' });
    expect(start.status).toBe(202);
    const verified = await request(app).post('/auth/login/verify-otp').send({
      challengeId: start.body.challengeId,
      code: latestCode(email, 'login'),
    });
    expect(verified.status).toBe(200);
    expect(verified.body.user).toMatchObject({ phoneNumber: '+919812345678', dateOfBirth: '1985-05-15' });
    expect((await request(app).post('/auth/login').send({ email, password: 'verysecure123' })).status).toBe(202);
  });

  it('normalizes mobile numbers before uniqueness checks and does not reveal the other account', async () => {
    const existingEmail = uniqueEmail('phone-owner');
    await userRepository.create('Private User', existingEmail, await hashPassword('verysecure123'), true, '+919823456789', '1990-01-01');
    const duplicate = await request(app).post('/auth/signup').send({
      name: 'Another User',
      email: uniqueEmail('phone-duplicate'),
      password: 'verysecure123',
      phoneNumber: '+91 98234-56789',
      dateOfBirth: '1991-01-01',
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('PHONE_IN_USE');
    expect(duplicate.body.message).not.toContain(existingEmail);
    expect(duplicate.body.message).not.toContain('Private User');
  });

  it('rejects expired login OTP and limits verification attempts', async () => {
    const email = uniqueEmail('login-limits');
    await verifiedSignup(email);
    const expiredStart = await request(app)
      .post('/auth/login')
      .send({ email, password: 'verysecure123', ...profileFor(email) });
    db.prepare('UPDATE otp_challenges SET expires_at = 0 WHERE id = ?').run(
      expiredStart.body.challengeId,
    );
    const expired = await request(app)
      .post('/auth/login/verify-otp')
      .send({ challengeId: expiredStart.body.challengeId, code: latestCode(email, 'login') });
    expect(expired.status).toBe(410);
    const limitedStart = await request(app)
      .post('/auth/login')
      .send({ email, password: 'verysecure123', ...profileFor(email) });
    for (let index = 0; index < 5; index += 1)
      await request(app)
        .post('/auth/login/verify-otp')
        .send({ challengeId: limitedStart.body.challengeId, code: '333333' });
    const limited = await request(app)
      .post('/auth/login/verify-otp')
      .send({ challengeId: limitedStart.body.challengeId, code: '333333' });
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('OTP_ATTEMPTS_EXCEEDED');
  });

  it('reports unavailable email delivery without returning an OTP', async () => {
    emailService.setDeliveryForTests(async () => {
      throw Object.assign(new Error('Unavailable'), {
        status: 503,
        code: 'EMAIL_SERVICE_UNAVAILABLE',
      });
    });
    const email = uniqueEmail('unavailable');
    const response = await request(app)
      .post('/auth/signup')
      .send({ name: 'No Email', email, password: 'verysecure123', ...profileFor(email) });
    expect(response.status).toBe(503);
    expect(response.body.code).toBe('EMAIL_SERVICE_UNAVAILABLE');
    expect(response.body.code).not.toMatch(/^\d{6}$/);
    emailService.setDeliveryForTests(async (message) => {
      delivered.push(message);
    });
  });

  it('does not pretend Gemini is the primary classifier', async () => {
    const email = uniqueEmail('analysis');
    const signup = await verifiedSignup(email);
    const response = await request(app)
      .post('/analysis/image')
      .set('Authorization', `Bearer ${signup.body.token}`)
      .send({ imageBase64: 'a'.repeat(200) });
    expect(response.status).toBe(503);
    expect(response.body.code).toBe('PRIMARY_MODEL_UNAVAILABLE');
    expect(response.body).toMatchObject({
      stage: 'primary_classifier',
      transport: 'json_base64',
      imageReceived: true,
      primaryModel: 'not_configured',
      ocr: 'not_configured',
    });
    expect(response.body.estimatedImageBytes).toBeGreaterThan(0);
  });
});
