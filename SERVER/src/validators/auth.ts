import { z } from 'zod';
import { authPolicy, emailPattern, normalizeEmail } from '../config/publicAuthPolicy.js';
const email = z.string().transform(normalizeEmail).pipe(z.string().regex(emailPattern));
const password = z.string().min(authPolicy.passwordMin).max(authPolicy.passwordMax);
export const signupSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email,
  password,
});
export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
});
export const verifyOtpSchema = z.object({
  challengeId: z.uuid(),
  code: z.string().regex(/^\d{6}$/),
});
export const resendOtpSchema = z.object({ challengeId: z.uuid() });
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z
  .object({
    resetToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    password,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords must match.',
  });
