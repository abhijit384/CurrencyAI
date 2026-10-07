import { describe, expect, it } from 'vitest';
import { isValidDateOfBirth, isValidIndianPhone, normalizeIndianPhone } from '../src/config/profilePolicy.js';
import { loginSchema, signupSchema } from '../src/validators/auth.js';

describe('Indian account profile details', () => {
  it('normalizes accepted Indian mobile formats into unique E.164 values', () => {
    expect(normalizeIndianPhone('98765 43210')).toBe('+919876543210');
    expect(normalizeIndianPhone('91-9876543210')).toBe('+919876543210');
    expect(isValidIndianPhone('+919876543210')).toBe(true);
    expect(isValidIndianPhone('5876543210')).toBe(false);
  });

  it('rejects impossible and future dates of birth', () => {
    expect(isValidDateOfBirth('1990-02-28')).toBe(true);
    expect(isValidDateOfBirth('2025-02-30')).toBe(false);
    expect(isValidDateOfBirth(new Date(Date.now() + 86400000).toISOString().slice(0, 10))).toBe(false);
  });

  it('requires profile fields at signup, but only demands them at login when supplied by legacy accounts', () => {
    const account = { name: 'Test User', email: 'user@example.com', password: 'password123' };
    expect(signupSchema.safeParse(account).success).toBe(false);
    expect(signupSchema.safeParse({ ...account, phoneNumber: '9876543210', dateOfBirth: '1990-01-01' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: account.email, password: account.password }).success).toBe(true);
    expect(loginSchema.safeParse({ email: account.email, password: account.password, phoneNumber: '9876543210' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: account.email, password: account.password, dateOfBirth: '1990-01-01' }).success).toBe(true);
  });
});
