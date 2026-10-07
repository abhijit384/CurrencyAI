import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app/createApp.js';
import { db } from '../src/config/database.js';
import { userRepository } from '../src/repositories/userRepository.js';
import { emailService, type OtpEmail } from '../src/services/emailService.js';
import { authService } from '../src/services/authService.js';
import { comparePassword, hashPassword } from '../src/services/passwordHash.js';
import { signupSchema } from '../src/validators/auth.js';
import { validEmail } from '../src/config/publicAuthPolicy.js';
import { z } from 'zod';

const app = createApp();
const delivered: OtpEmail[] = [];
const emailFor = () => `${randomUUID()}@example.com`;
const profile = { phoneNumber: '9876543210', dateOfBirth: '1990-01-01' };
let phoneSequence = 0;
const codeFor = (email: string, purpose: OtpEmail['purpose']) =>
  delivered.findLast((value) => value.to === email && value.purpose === purpose)!.code;
beforeAll(() =>
  emailService.setDeliveryForTests(async (message) => {
    delivered.push(message);
  }),
);
afterAll(() => emailService.setDeliveryForTests(null));
const account = async () => {
  const email = emailFor();
  const user = await userRepository.create(
    'Reset Tester',
    email,
    await hashPassword('Old password 123!'),
    true,
    `98${String(++phoneSequence).padStart(8, '0')}`,
    '1990-01-01',
  );
  return { email, user };
};
const start = (email: string) => request(app).post('/auth/password/forgot').send({ email });
const verify = (challengeId: string, code: string) =>
  request(app).post('/auth/password/verify-otp').send({ challengeId, code });
const reset = (resetToken: string, password = 'New password 456!', confirmPassword = password) =>
  request(app).post('/auth/password/reset').send({ resetToken, password, confirmPassword });

describe('password recovery API', () => {
  it('prevents two simultaneous reset requests from sending two codes', async () => {
    const { email } = await account();
    const responses = await Promise.all([start(email), start(email)]);
    expect(responses.map((response) => response.status).sort()).toEqual([202, 429]);
    expect(
      delivered.filter((message) => message.to === email && message.purpose === 'password_reset'),
    ).toHaveLength(1);
  });
  it('enforces the persistent five-requests-per-hour email limit', async () => {
    const { email } = await account();
    const begun = await start(email);
    db.prepare(
      'UPDATE password_reset_challenges SET created_at = created_at - 61000 WHERE id = ?',
    ).run(begun.body.challengeId);
    for (let i = 0; i < 4; i++)
      db.prepare(
        "INSERT INTO password_reset_challenges (id,purpose,email,otp_hash,expires_at,resend_available_at,attempts_remaining,created_at) VALUES (?,'password_reset',?,'fixture',0,0,0,?)",
      ).run(randomUUID(), email, Date.now() - 61000);
    const limited = await start(email);
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('RESET_SEND_LIMIT');
    expect(delivered.filter((message) => message.to === email)).toHaveLength(1);
  });
  it('returns the same generic response shape for known and unknown email, without mailing unknown users', async () => {
    const { email } = await account();
    const unknown = emailFor();
    const known = await start(`  ${email.toUpperCase()}  `);
    const absent = await start(unknown);
    expect(known.status).toBe(202);
    expect(absent.status).toBe(202);
    expect(Object.keys(known.body).sort()).toEqual(Object.keys(absent.body).sort());
    expect(known.body.message).toBe(absent.body.message);
    expect(known.body).not.toHaveProperty('code');
    expect(known.body).not.toHaveProperty('token');
    expect(delivered.some((item) => item.to === unknown)).toBe(false);
    const row = db
      .prepare('SELECT otp_hash FROM password_reset_challenges WHERE id = ?')
      .get(known.body.challengeId) as { otp_hash: string };
    expect(row.otp_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(row.otp_hash).not.toContain(codeFor(email, 'password_reset'));
  });
  it('rejects malformed input without sending email', async () => {
    const count = delivered.length;
    expect((await start('invalid')).status).toBe(400);
    expect(delivered.length).toBe(count);
  });
  it('rejects wrong, exhausted and expired reset codes', async () => {
    const { email } = await account();
    const begun = await start(email);
    const code = codeFor(email, 'password_reset');
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++)
      expect((await verify(begun.body.challengeId, wrong)).body.code).toBe('OTP_INVALID');
    expect((await verify(begun.body.challengeId, code)).body.code).toBe('OTP_ATTEMPTS_EXCEEDED');
    db.prepare(
      'UPDATE password_reset_challenges SET attempts_remaining = 5, expires_at = 0 WHERE id = ?',
    ).run(begun.body.challengeId);
    expect((await verify(begun.body.challengeId, code)).body.code).toBe('OTP_EXPIRED');
  });
  it('isolates all OTP purposes and never grants an access token for reset verification', async () => {
    const { email } = await account();
    const begun = await start(email);
    const code = codeFor(email, 'password_reset');
    for (const purpose of ['signup', 'login'])
      expect(
        (
          await request(app)
            .post(`/auth/${purpose}/verify-otp`)
            .send({ challengeId: begun.body.challengeId, code })
        ).body.code,
      ).toBe('OTP_INVALID');
    const login = await authService.login(email, 'Old password 123!');
    expect((await verify(login.challengeId, codeFor(email, 'login'))).body.code).toBe(
      'OTP_INVALID',
    );
    const signupEmail = emailFor();
    const signup = await authService.signup('Test', signupEmail, 'abcdefgh', '9876543211', '1990-01-01');
    expect((await verify(signup.challengeId, codeFor(signupEmail, 'signup'))).body.code).toBe(
      'OTP_INVALID',
    );
    const result = await verify(begun.body.challengeId, code);
    expect(result.status).toBe(200);
    expect(result.body.resetToken).toMatch(/^[\w-]{43}$/);
    expect(result.body.token).toBeUndefined();
    expect(
      (await request(app).get('/auth/me').set('Authorization', `Bearer ${result.body.resetToken}`))
        .status,
    ).toBe(401);
    expect((await verify(begun.body.challengeId, code)).status).toBe(400);
  });
  it('validates confirmation and length before consuming a reset credential', async () => {
    const { email } = await account();
    const begun = await start(email);
    const grant = await verify(begun.body.challengeId, codeFor(email, 'password_reset'));
    expect((await reset(grant.body.resetToken, 'short')).status).toBe(400);
    expect((await reset(grant.body.resetToken, 'abcdefgh', 'different')).status).toBe(400);
    expect((await reset(grant.body.resetToken, 'abcdefgh')).status).toBe(200);
  });
  it('atomically resets once, invalidates previous sessions/login challenges, and requires new-password login OTP', async () => {
    const { email } = await account();
    const login = await authService.login(email, 'Old password 123!');
    const session = await authService.verifyLogin(login.challengeId, codeFor(email, 'login'));
    const pendingLogin = await authService.login(email, 'Old password 123!');
    const begun = await start(email);
    const grant = await verify(begun.body.challengeId, codeFor(email, 'password_reset'));
    const results = await Promise.all([reset(grant.body.resetToken), reset(grant.body.resetToken)]);
    expect(results.map((value) => value.status).sort()).toEqual([200, 410]);
    expect(
      (await request(app).get('/auth/me').set('Authorization', `Bearer ${session.token}`)).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .post('/auth/login/verify-otp')
          .send({ challengeId: pendingLogin.challengeId, code: codeFor(email, 'login') })
      ).status,
    ).toBe(400);
    expect(
      (await request(app).post('/auth/login').send({ email, password: 'Old password 123!', ...profile }))
        .status,
    ).toBe(401);
    const newLogin = await request(app)
      .post('/auth/login')
      .send({ email, password: 'New password 456!', ...profile });
    expect(newLogin.status).toBe(202);
    expect(newLogin.body.token).toBeUndefined();
    const loggedIn = await request(app)
      .post('/auth/login/verify-otp')
      .send({ challengeId: newLogin.body.challengeId, code: codeFor(email, 'login') });
    expect(loggedIn.status).toBe(200);
    expect(
      (await request(app).get('/auth/me').set('Authorization', `Bearer ${loggedIn.body.token}`))
        .status,
    ).toBe(200);
  });
  it('rejects expired grants and supersedes old reset challenges', async () => {
    const { email } = await account();
    const begun = await start(email);
    const firstCode = codeFor(email, 'password_reset');
    const grant = await verify(begun.body.challengeId, firstCode);
    db.prepare('UPDATE password_reset_grants SET expires_at = 0').run();
    expect((await reset(grant.body.resetToken)).status).toBe(410);
    db.prepare(
      'UPDATE password_reset_challenges SET created_at = created_at - 61000 WHERE id = ?',
    ).run(begun.body.challengeId);
    const second = await start(email);
    expect(second.status).toBe(202);
    expect((await verify(begun.body.challengeId, firstCode)).status).toBe(400);
  });
  it('enforces reset request cooldown, resend cooldown and the three-resend limit', async () => {
    const { email } = await account();
    const begun = await start(email);
    expect((await start(email)).body.code).toBe('RESET_SEND_LIMIT');
    expect(
      (await request(app).post('/auth/otp/resend').send({ challengeId: begun.body.challengeId }))
        .body.code,
    ).toBe('OTP_RESEND_COOLDOWN');
    for (let i = 0; i < 3; i++) {
      db.prepare('UPDATE password_reset_challenges SET resend_available_at = 0 WHERE id = ?').run(
        begun.body.challengeId,
      );
      const old = codeFor(email, 'password_reset');
      const resent = await request(app)
        .post('/auth/otp/resend')
        .send({ challengeId: begun.body.challengeId });
      expect(resent.status).toBe(200);
      expect(codeFor(email, 'password_reset')).not.toBe(old);
      expect((await verify(begun.body.challengeId, old)).status).toBe(400);
    }
    db.prepare('UPDATE password_reset_challenges SET resend_available_at = 0 WHERE id = ?').run(
      begun.body.challengeId,
    );
    expect(
      (await request(app).post('/auth/otp/resend').send({ challengeId: begun.body.challengeId }))
        .body.code,
    ).toBe('OTP_RESEND_LIMIT');
  });
  it('fails honestly when email delivery is unavailable, for both known and unknown email', async () => {
    const { email } = await account();
    emailService.setDeliveryForTests(null);
    try {
      for (const value of [email, emailFor()]) {
        const result = await start(value);
        expect(result.status).toBe(503);
        expect(result.body.code).toBe('EMAIL_SERVICE_UNAVAILABLE');
        expect(result.body.challengeId).toBeUndefined();
      }
    } finally {
      emailService.setDeliveryForTests(async (message) => {
        delivered.push(message);
      });
    }
  });
});
describe('password hashing and email conformance', () => {
  it('hashes the entire allowed password and rejects a different suffix beyond byte 72', async () => {
    const password = 'é'.repeat(80) + 'A';
    const stored = await hashPassword(password);
    expect(await comparePassword(password, stored)).toBe(true);
    expect(await comparePassword('é'.repeat(80) + 'B', stored)).toBe(false);
  });
  it('preserves legacy bcrypt login', async () => {
    const stored = await bcrypt.hash('legacy123', 10);
    expect(await comparePassword('legacy123', stored)).toBe(true);
    expect(await comparePassword('incorrect', stored)).toBe(false);
  });
  it.each([
    'a@example.com',
    'a+b@example.co.in',
    '.a@example.com',
    'a..b@example.com',
    'a@-example.com',
    "o'hara@example.com",
    'a@b',
    'a b@example.com',
  ])('matches the existing Zod email syntax for %s', (email) => {
    expect(validEmail(email)).toBe(z.email().safeParse(email).success);
  });
  it('accepts normalized email at the signup boundary', () =>
    expect(
      signupSchema.parse({ name: ' User ', email: ' User@Example.COM ', password: 'abcdefgh', phoneNumber: '9876543210', dateOfBirth: '1990-01-01' })
        .email,
    ).toBe('user@example.com'));
});
