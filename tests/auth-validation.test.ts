import { describe, expect, it } from 'vitest';
import {
  emailErrors,
  loginErrors,
  normalizeEmail,
  passwordErrors,
  passwordStrength,
  signupErrors,
  SubmissionGate,
  validEmail,
  validPassword,
} from '../src/auth/validation';
import { ResetCredential } from '../src/auth/ResetCredential';

describe('shared authentication policy', () => {
  it('normalizes surrounding whitespace and email case', () => {
    expect(normalizeEmail('  Test.User@Example.COM  ')).toBe('test.user@example.com');
    expect(emailErrors('  Test.User@Example.COM  ')).toEqual({});
  });
  it.each([
    'plain',
    'a@b',
    'a b@example.com',
    '.user@example.com',
    'user..name@example.com',
    'user@-domain.com',
    'user@domain.c',
    'user@example.com\nattacker',
  ])('rejects invalid email %s', (value) => expect(validEmail(value)).toBe(false));
  it.each([
    'user+tag@example.com',
    'name.surname@example.co.in',
    'x@example.com',
    "o'hara@example.com",
  ])('accepts supported email syntax %s', (value) => expect(validEmail(value)).toBe(true));
  it('keeps the existing length-only password policy', () => {
    expect(validPassword('abcdefgh')).toBe(true);
    expect(validPassword('12345678')).toBe(true);
    expect(validPassword('é'.repeat(128))).toBe(true);
    expect(validPassword('a'.repeat(129))).toBe(false);
    expect(validPassword('short')).toBe(false);
  });
  it('identifies the first invalid field and confirmation mismatch', () => {
    expect(Object.keys(signupErrors('A', 'bad', 'x', 'y'))).toEqual([
      'name',
      'email',
      'password',
      'confirm',
    ]);
    expect(passwordErrors('abcdefgh', 'different')).toEqual({ confirm: 'Passwords do not match.' });
    expect(signupErrors('Test User', 'a@example.com', 'abcdefgh', 'abcdefgh')).toEqual({});
  });
  it('permits legacy login passwords without imposing the new-password minimum', () => {
    expect(loginErrors('a@example.com', 'old')).toEqual({});
    expect(loginErrors('a@example.com', '')).toHaveProperty('password');
  });
  it('does not turn strength recommendations into acceptance rules', () => {
    expect(passwordStrength('abcdefgh').label).toBe('Weak');
    expect(passwordErrors('abcdefgh', 'abcdefgh')).toEqual({});
    expect(passwordStrength('A varied password 2026!').label).toBe('Strong');
  });
});
describe('auth request and reset credential lifecycle', () => {
  it('rejects duplicate presses until a request finishes, then permits retry', () => {
    const gate = new SubmissionGate();
    expect(gate.enter()).toBe(true);
    expect(gate.enter()).toBe(false);
    gate.leave();
    expect(gate.enter()).toBe(true);
  });
  it('keeps a reset credential only until its deadline or explicit discard', () => {
    let now = 0;
    const grant = new ResetCredential(() => now);
    grant.set('memory-only', 300);
    expect(grant.get()).toBe('memory-only');
    now = 300000;
    expect(grant.valid()).toBe(false);
    expect(() => grant.get()).toThrow();
    grant.set('replacement', 300);
    grant.clear();
    expect(grant.valid()).toBe(false);
  });
  it('caps server-provided lifetimes to five minutes', () => {
    let now = 0;
    const grant = new ResetCredential(() => now);
    grant.set('token', 100000);
    now = 300000;
    expect(grant.valid()).toBe(false);
  });
});
