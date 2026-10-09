import { z } from 'zod';
import { userSchema, resultSchema, historySchema } from '@/lib/contracts';
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
    public details?: unknown,
  ) {
    super(message);
  }
}
const messages: Record<string, string> = {
  INVALID_CREDENTIALS: 'Email or password is incorrect.',
  INVALID_TOKEN: 'Please log in again.',
  UNAUTHORIZED: 'Please log in to continue.',
  OTP_INVALID: 'That code is invalid or has already been used.',
  OTP_EXPIRED: 'That code expired. Request a new one.',
  OTP_RESEND_COOLDOWN: 'Please wait before requesting another code.',
  EMAIL_IN_USE: 'An account already exists for this email.',
  PHONE_IN_USE: 'This Indian mobile number is already linked to an account.',
  PROFILE_DETAILS_REQUIRED: 'Add your Indian mobile number and date of birth once to complete your existing account.',
  EMAIL_DELIVERY_FAILED: 'We could not deliver the email. Please try again.',
  AUTH_RATE_LIMITED: 'Too many attempts. Please wait and try again.',
  DATABASE_UNAVAILABLE: 'The cloud database is temporarily unavailable. Please try again shortly.',
  API_UNAVAILABLE: 'The CurrencyAI cloud service may still be starting. Please wait a moment and try again.',
  AI_UNAVAILABLE: 'CurrencyAI’s help assistant is unavailable right now. Please try again shortly.',
  EMAIL_SERVICE_UNAVAILABLE: 'Email verification is temporarily unavailable. Please try again.',
  OFFLINE: 'CurrencyAI Web needs an internet connection for this analysis.',
  RESULT_EXPIRED: 'This result expired. Please scan again before saving.',
  RESULT_NOT_ELIGIBLE: 'Unverified results cannot be saved as verified scans.',
  ACCOUNT_LINK_REQUIRED: 'An account already exists with this email. Sign in with your existing CurrencyAI email account. Provider linking is not available yet.',
  OAUTH_EXCHANGE_INVALID: 'This sign-in link has expired or was already used. Start again from CurrencyAI.',
};
export async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  body?: unknown,
  signal?: AbortSignal,
  method?: 'GET' | 'POST' | 'DELETE',
): Promise<T> {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL || '/api/currency';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 155000);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) controller.abort();
  try {
    const response = await fetch(base + '/' + path, {
      method: method ?? (body === undefined ? 'GET' : 'POST'),
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store',
    });
    const value: unknown = await response.json();
    if (!response.ok) {
      const error = z.object({ code: z.string().optional(), details: z.unknown().optional() }).safeParse(value);
      const code = error.success ? (error.data.code ?? 'API_UNAVAILABLE') : 'API_UNAVAILABLE';
      throw new ApiError(
        code,
        messages[code] ??
          (response.status === 401
            ? 'Please log in again.'
            : 'This action could not be completed. Please try again.'),
        response.status,
        error.success ? error.data.details : undefined,
      );
    }
    const parsed = schema.safeParse(value);
    if (!parsed.success)
      throw new ApiError(
        'INVALID_RESPONSE',
        'The response could not be read safely. Please try again.',
        502,
      );
    return parsed.data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted)
      throw new ApiError(
        'CANCELLED',
        signal?.aborted ? 'The request was cancelled.' : 'The request timed out. Please try again.',
        408,
      );
    throw new ApiError('OFFLINE', messages.OFFLINE!, 0);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}
const challenge = z.object({
  challengeId: z.string(),
  emailHint: z.string(),
  expiresInSeconds: z.number(),
  resendAvailableInSeconds: z.number(),
});
const deleted = z.object({ deleted: z.boolean() });
const supportTicketResult = z.object({ caseId: z.string().min(8), received: z.literal(true), customerConfirmationSent: z.boolean().optional() });
const supportAnswer = z.object({
  answer: z.string(),
  resolved: z.boolean(),
  category: z.enum(['account', 'scan', 'accessibility', 'privacy', 'technical', 'other']),
  ticketSummary: z.string(),
});
export const api = {
  me: (signal?: AbortSignal) =>
    request('auth/me', z.object({ user: userSchema }), undefined, signal),
  login: (email: string, password: string, phoneNumber?: string, dateOfBirth?: string) =>
    request('auth/login', challenge, { email, password, phoneNumber, dateOfBirth }),
  signup: (name: string, email: string, password: string, phoneNumber: string, dateOfBirth: string) =>
    request('auth/signup', challenge, { name, email, password, phoneNumber, dateOfBirth }),
  updateProfile: (name: string, phoneNumber: string, dateOfBirth: string) =>
    request('auth/profile', z.object({ user: userSchema }), { name, phoneNumber, dateOfBirth }),
  forgot: (email: string) => request('auth/password/forgot', challenge, { email }),
  challenge: () =>
    request(
      'auth/challenge',
      z.object({
        purpose: z.enum(['login', 'signup', 'password']),
        emailHint: z.string(),
        expiresAt: z.number(),
        resendAt: z.number(),
        firstLogin: z.boolean().optional(),
      }),
    ),
  verify: (code: string) =>
    request(
      'auth/verify',
      z.object({ reset: z.boolean().optional(), firstLogin: z.boolean().optional(), user: userSchema.optional() }),
      { code },
    ),
  resend: () => request('auth/otp/resend', challenge, {}),
  reset: (password: string, confirmPassword: string) =>
    request('auth/password/reset', z.object({ message: z.string() }), {
      password,
      confirmPassword,
    }),
  logout: () => request('auth/logout', z.object({ ok: z.boolean() }), {}),
  oauthExchange: (code: string) =>
    request('auth/oauth/exchange', challenge.extend({ firstLogin: z.boolean().optional() }), { code, client: 'web' }),
  history: (signal?: AbortSignal) => request('history', historySchema, undefined, signal),
  deleteHistoryItem: (id: string) => request('history/' + encodeURIComponent(id), deleted, undefined, undefined, 'DELETE'),
  clearHistory: () => request('history', z.object({ deletedCount: z.number() }), undefined, undefined, 'DELETE'),
  supportTicket: (ticket: { name: string; email: string; category: 'account' | 'scan' | 'accessibility' | 'privacy' | 'technical' | 'other'; message: string }) =>
    request('support/tickets', supportTicketResult, ticket),
  supportAssistantChat: (messages: { role: 'user' | 'assistant'; content: string }[], language: 'en' | 'hi' | 'bn' = 'en') =>
    request('support/assistant/chat', supportAnswer, { messages, language }),
  requestAccountDeletion: () => request('auth/account/delete/request', challenge, {}),
  confirmAccountDeletion: (challengeId: string, code: string) => request('auth/account/delete/confirm', z.object({ ok: z.boolean() }), { challengeId, code }),
  saveResult: (scanId: string) => request('history', z.object({ id: z.string() }), { scanId }),
  scan: (
    front: { imageBase64: string; width: number; height: number; mimeType: 'image/jpeg' },
    scanId: string,
    signal: AbortSignal,
  ) => request('scan', resultSchema, { front, scanId }, signal),
};
