import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { database, isPostgres } from '../config/database.js';
import { env } from '../config/env.js';
import {
  otpRepository,
  type OtpChallengeRow,
  type OtpPurpose,
} from '../repositories/otpRepository.js';
import { emailService } from './emailService.js';

const EXPIRES_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_RESENDS = 3;
const resending = new Set<string>();
const fail = (status: number, code: string, message: string, details?: unknown) =>
  Object.assign(new Error(message), { status, code, details });
const codeFor = () => randomInt(0, 1_000_000).toString().padStart(6, '0');
const digest = (id: string, code: string) =>
  createHmac('sha256', env.AUTH_SECRET).update(`${id}:${code}`).digest('hex');
const matches = (actual: string, expected: string) => {
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};
export const maskEmail = (email: string) => {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}${'*'.repeat(Math.max(3, local.length - 1))}@${domain}`;
};

export const otpService = {
  limits: {
    expiresSeconds: EXPIRES_MS / 1000,
    resendCooldownSeconds: RESEND_COOLDOWN_MS / 1000,
    maxAttempts: MAX_ATTEMPTS,
    maxResends: MAX_RESENDS,
  },
  async create(input: {
    purpose: OtpPurpose;
    email: string;
    userId?: string;
    name?: string;
    passwordHash?: string;
    phoneNumber?: string;
    dateOfBirth?: string;
  }) {
    const now = Date.now();
    const id = randomUUID();
    const code = codeFor();
    await otpRepository.invalidate(input.email, input.purpose, now);
    const row: OtpChallengeRow = {
      id,
      purpose: input.purpose,
      email: input.email,
      user_id: input.userId ?? null,
      pending_name: input.name ?? null,
      pending_password_hash: input.passwordHash ?? null,
      pending_phone_number: input.phoneNumber ?? null,
      pending_date_of_birth: input.dateOfBirth ?? null,
      otp_hash: digest(id, code),
      expires_at: now + EXPIRES_MS,
      resend_available_at: now + RESEND_COOLDOWN_MS,
      attempts_remaining: MAX_ATTEMPTS,
      resend_count: 0,
      consumed_at: null,
      created_at: now,
    };
    await otpRepository.create(row);
    try {
      emailService.ensureAvailable();
      if (input.purpose !== 'password_reset' || input.userId)
        await emailService.sendOtp({ to: input.email, code, purpose: input.purpose });
    } catch (error) {
      await otpRepository.remove(id);
      throw error;
    }
    return {
      challengeId: id,
      emailHint: maskEmail(input.email),
      expiresInSeconds: EXPIRES_MS / 1000,
      resendAvailableInSeconds: RESEND_COOLDOWN_MS / 1000,
    };
  },
  async verify(challengeId: string, purpose: OtpPurpose, code: string) {
    const result = await database.transaction(async () => {
    const table = purpose === 'password_reset' ? 'password_reset_challenges' : 'otp_challenges';
    // Row locking keeps concurrent verifies from consuming the same OTP twice.
    const row = await database.get<OtpChallengeRow>(
      `SELECT * FROM ${table} WHERE id = ?${isPostgres ? ' FOR UPDATE' : ''}`, challengeId);
    const now = Date.now();
    if (!row || row.purpose !== purpose || row.consumed_at)
      return { error: fail(400, 'OTP_INVALID', 'The verification code is invalid or has already been used.') };
    if (row.expires_at <= now)
      return { error: fail(410, 'OTP_EXPIRED', 'The verification code has expired. Request a new code.') };
    if (row.attempts_remaining <= 0)
      return { error: fail(429, 'OTP_ATTEMPTS_EXCEEDED', 'Too many incorrect attempts. Request a new code.') };
    if (!matches(digest(row.id, code), row.otp_hash)) {
      await otpRepository.decrementAttempts(row.id);
      return { error: fail(400, 'OTP_INVALID', 'The verification code is incorrect.', {
        attemptsRemaining: row.attempts_remaining - 1,
      }) };
    }
    await otpRepository.consume(row.id, now);
    return { row };
    });
    if ('error' in result) throw result.error;
    return result.row;
  },
  async resend(challengeId: string) {
    const row = await otpRepository.find(challengeId);
    const now = Date.now();
    if (!row || row.consumed_at)
      throw fail(400, 'OTP_INVALID', 'This verification request is no longer active.');
    if (row.resend_available_at > now)
      throw fail(429, 'OTP_RESEND_COOLDOWN', 'Please wait before requesting another code.', {
        retryAfterSeconds: Math.ceil((row.resend_available_at - now) / 1000),
      });
    if (row.resend_count >= MAX_RESENDS)
      throw fail(
        429,
        'OTP_RESEND_LIMIT',
        'Too many verification codes requested. Start again later.',
      );
    if (resending.has(challengeId))
      throw fail(429, 'OTP_RESEND_COOLDOWN', 'A new code is already being requested.');
    resending.add(challengeId);
    try {
      let code = codeFor();
      while (matches(digest(row.id, code), row.otp_hash)) code = codeFor();
      emailService.ensureAvailable();
      if (row.purpose !== 'password_reset' || row.user_id)
        await emailService.sendOtp({ to: row.email, code, purpose: row.purpose });
      const current = await otpRepository.find(row.id);
      if (!current || current.consumed_at)
        throw fail(400, 'OTP_INVALID', 'This verification request is no longer active.');
      const deliveredAt = Date.now();
      await otpRepository.rotate(
        row.id,
        digest(row.id, code),
        deliveredAt + EXPIRES_MS,
        deliveredAt + RESEND_COOLDOWN_MS,
      );
    } finally {
      resending.delete(challengeId);
    }
    return {
      challengeId: row.id,
      emailHint: maskEmail(row.email),
      expiresInSeconds: EXPIRES_MS / 1000,
      resendAvailableInSeconds: RESEND_COOLDOWN_MS / 1000,
    };
  },
};
