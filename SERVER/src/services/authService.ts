import { comparePassword, hashPassword } from './passwordHash.js';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { userRepository, type UserRow } from '../repositories/userRepository.js';
import { otpService } from './otpService.js';
const publicUser = (user: UserRow) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  emailVerified: Boolean(user.email_verified_at),
});
const token = (user: UserRow) =>
  jwt.sign({ sub: user.id, type: 'access', version: user.token_version }, env.AUTH_SECRET, {
    expiresIn: '7d',
    issuer: 'currencyai-api',
  });
export const authService = {
  async signup(name: string, email: string, password: string) {
    if (await userRepository.findByEmail(email))
      throw Object.assign(new Error('An account already exists for this email.'), {
        status: 409,
        code: 'EMAIL_IN_USE',
      });
    return otpService.create({
      purpose: 'signup',
      name,
      email,
      passwordHash: await hashPassword(password),
    });
  },
  async verifySignup(challengeId: string, code: string) {
    const challenge = await otpService.verify(challengeId, 'signup', code);
    if (!challenge.pending_name || !challenge.pending_password_hash)
      throw Object.assign(new Error('Signup verification data is unavailable.'), {
        status: 400,
        code: 'OTP_INVALID',
      });
    if (await userRepository.findByEmail(challenge.email))
      throw Object.assign(new Error('An account already exists for this email.'), {
        status: 409,
        code: 'EMAIL_IN_USE',
      });
    const user = await userRepository.create(
      challenge.pending_name,
      challenge.email,
      challenge.pending_password_hash,
      true,
    );
    return { user: publicUser(user), token: token(user) };
  },
  async login(email: string, password: string) {
    const user = await userRepository.findByEmail(email);
    if (
      !user ||
      !(await comparePassword(password, user.password_hash)) ||
      (await userRepository.findById(user.id))?.token_version !== user.token_version
    )
      throw Object.assign(new Error('Email or password is incorrect.'), {
        status: 401,
        code: 'INVALID_CREDENTIALS',
      });
    return otpService.create({ purpose: 'login', email: user.email, userId: user.id });
  },
  async verifyLogin(challengeId: string, code: string) {
    const challenge = await otpService.verify(challengeId, 'login', code);
    const user = challenge.user_id ? await userRepository.findById(challenge.user_id) : undefined;
    if (!user)
      throw Object.assign(new Error('This verification request is no longer valid.'), {
        status: 400,
        code: 'OTP_INVALID',
      });
    if (!user.email_verified_at) user.email_verified_at = await userRepository.markVerified(user.id);
    return { user: publicUser(user), token: token(user) };
  },
  resendOtp(challengeId: string) {
    return otpService.resend(challengeId);
  },
  async verify(value: string) {
    const payload = jwt.verify(value, env.AUTH_SECRET, { issuer: 'currencyai-api' });
    if (typeof payload !== 'object' || typeof payload.sub !== 'string' || payload.type !== 'access')
      throw new Error('INVALID_TOKEN');
    const user = await userRepository.findById(payload.sub);
    if (!user || (payload.version ?? 0) !== user.token_version) throw new Error('INVALID_TOKEN');
    return payload.sub;
  },
  publicUser,
};
