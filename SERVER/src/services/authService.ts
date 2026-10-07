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
  phoneNumber: user.phone_number,
  dateOfBirth: user.date_of_birth,
});
const token = (user: UserRow) =>
  jwt.sign({ sub: user.id, type: 'access', version: user.token_version }, env.AUTH_SECRET, {
    expiresIn: '7d',
    issuer: 'currencyai-api',
  });
export const authService = {
  issueToken: token,
  async signup(
    name: string,
    email: string,
    password: string,
    phoneNumber: string,
    dateOfBirth: string,
  ) {
    if (await userRepository.findByEmail(email))
      throw Object.assign(new Error('An account already exists for this email.'), {
        status: 409,
        code: 'EMAIL_IN_USE',
      });
    if (await userRepository.findByPhoneNumber(phoneNumber))
      throw Object.assign(new Error('This Indian mobile number is already linked to an account.'), {
        status: 409,
        code: 'PHONE_IN_USE',
      });
    return otpService.create({
      purpose: 'signup',
      name,
      email,
      passwordHash: await hashPassword(password),
      phoneNumber,
      dateOfBirth,
    });
  },
  async verifySignup(challengeId: string, code: string) {
    const challenge = await otpService.verify(challengeId, 'signup', code);
    if (
      !challenge.pending_name ||
      !challenge.pending_password_hash ||
      !challenge.pending_phone_number ||
      !challenge.pending_date_of_birth
    )
      throw Object.assign(new Error('Signup verification data is unavailable.'), {
        status: 400,
        code: 'OTP_INVALID',
      });
    if (await userRepository.findByEmail(challenge.email))
      throw Object.assign(new Error('An account already exists for this email.'), {
        status: 409,
        code: 'EMAIL_IN_USE',
      });
    if (await userRepository.findByPhoneNumber(challenge.pending_phone_number))
      throw Object.assign(new Error('This Indian mobile number is already linked to an account.'), {
        status: 409,
        code: 'PHONE_IN_USE',
      });
    let user: UserRow;
    try {
      user = await userRepository.create(
        challenge.pending_name,
        challenge.email,
        challenge.pending_password_hash,
        true,
        challenge.pending_phone_number,
        challenge.pending_date_of_birth,
      );
    } catch (error) {
      if (/phone_number|users_phone_number_unique|23505|SQLITE_CONSTRAINT_UNIQUE/i.test(String(error)))
        throw Object.assign(new Error('This Indian mobile number is already linked to an account.'), {
          status: 409,
          code: 'PHONE_IN_USE',
        });
      throw error;
    }
    return { user: publicUser(user), token: token(user) };
  },
  async login(email: string, password: string, phoneNumber?: string, dateOfBirth?: string) {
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
    const phoneToComplete = user.phone_number ? undefined : phoneNumber;
    const dateOfBirthToComplete = user.date_of_birth ? undefined : dateOfBirth;
    const missingFields = [
      ...(!user.phone_number && !phoneToComplete ? ['phoneNumber'] : []),
      ...(!user.date_of_birth && !dateOfBirthToComplete ? ['dateOfBirth'] : []),
    ];
    if (missingFields.length)
      throw Object.assign(new Error('Add your Indian mobile number and date of birth to continue.'), {
        status: 428,
        code: 'PROFILE_DETAILS_REQUIRED',
        details: { missingFields },
      });
    if (phoneToComplete) {
      const phoneOwner = await userRepository.findByPhoneNumber(phoneToComplete);
      if (phoneOwner && phoneOwner.id !== user.id)
        throw Object.assign(new Error('This Indian mobile number is already linked to another account.'), {
          status: 409,
          code: 'PHONE_IN_USE',
        });
    }
    return otpService.create({
      purpose: 'login',
      email: user.email,
      userId: user.id,
      phoneNumber: phoneToComplete,
      dateOfBirth: dateOfBirthToComplete,
    });
  },
  async verifyLogin(challengeId: string, code: string) {
    const challenge = await otpService.verify(challengeId, 'login', code);
    const user = challenge.user_id ? await userRepository.findById(challenge.user_id) : undefined;
    if (!user)
      throw Object.assign(new Error('This verification request is no longer valid.'), {
        status: 400,
        code: 'OTP_INVALID',
      });
    if (challenge.pending_phone_number || challenge.pending_date_of_birth) {
      const phoneOwner = challenge.pending_phone_number
        ? await userRepository.findByPhoneNumber(challenge.pending_phone_number)
        : undefined;
      if (phoneOwner && phoneOwner.id !== user.id)
        throw Object.assign(new Error('This Indian mobile number is already linked to another account.'), {
          status: 409,
          code: 'PHONE_IN_USE',
        });
      try {
        const updated = await userRepository.completeMissingProfile(
          user.id,
          challenge.pending_phone_number ?? undefined,
          challenge.pending_date_of_birth ?? undefined,
        );
        if (updated) Object.assign(user, updated);
      } catch (error) {
        if (/phone_number|users_phone_number_unique|23505|SQLITE_CONSTRAINT_UNIQUE/i.test(String(error)))
          throw Object.assign(new Error('This Indian mobile number is already linked to another account.'), {
            status: 409,
            code: 'PHONE_IN_USE',
          });
        throw error;
      }
    }
    if (!user.email_verified_at) user.email_verified_at = await userRepository.markVerified(user.id);
    return { user: publicUser(user), token: token(user) };
  },
  resendOtp(challengeId: string) {
    return otpService.resend(challengeId);
  },
  async updateProfile(userId: string, name: string, phoneNumber: string, dateOfBirth: string) {
    const existing = await userRepository.findByPhoneNumber(phoneNumber);
    if (existing && existing.id !== userId)
      throw Object.assign(new Error('This Indian mobile number is already linked to another account.'), {
        status: 409,
        code: 'PHONE_IN_USE',
      });
    try {
      const user = await userRepository.updateProfile(userId, name, phoneNumber, dateOfBirth);
      if (!user) throw Object.assign(new Error('Account not found.'), { status: 404, code: 'USER_NOT_FOUND' });
      return { user: publicUser(user) };
    } catch (error) {
      if (/phone_number|users_phone_number_unique|23505|SQLITE_CONSTRAINT_UNIQUE/i.test(String(error)))
        throw Object.assign(new Error('This Indian mobile number is already linked to another account.'), {
          status: 409,
          code: 'PHONE_IN_USE',
        });
      throw error;
    }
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
