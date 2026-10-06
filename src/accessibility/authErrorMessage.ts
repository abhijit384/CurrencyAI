/** Local, deterministic messages. Never send server error text or user-entered values to TTS. */
export function authErrorMessage(error: unknown, fallback: string): string {
  const failure = error as { serverCode?: string; code?: string; status?: number } | null;
  const messages: Record<string, string> = {
    EMAIL_IN_USE: 'An account with this email already exists. Choose Log In or use another email.',
    INVALID_CREDENTIALS: 'Your email or password is incorrect. Please try again.',
    OTP_INVALID:
      'The verification code is incorrect or no longer active. Try again or request a new code.',
    OTP_EXPIRED: 'The verification code has expired. Request a new code.',
    OTP_ATTEMPTS_EXCEEDED: 'Too many incorrect attempts. Request a new code.',
    OTP_RESEND_COOLDOWN: 'Please wait before requesting another verification code.',
    OTP_RESEND_LIMIT: 'Too many verification codes requested. Start again later.',
    RESET_EXPIRED: 'Reset verification has expired or was already used. Request a new reset code.',
    RESET_SEND_LIMIT: 'Please wait before requesting another reset code.',
    AUTH_RATE_LIMIT: 'Too many requests. Please try again later.',
    EMAIL_SERVICE_UNAVAILABLE: 'Email delivery is temporarily unavailable. Please try again later.',
    VALIDATION_ERROR: 'Please check the information you entered.',
    NETWORK_ERROR: 'I could not reach CurrencyAI. Check the connection and try again.',
    TIMEOUT: 'CurrencyAI took too long to respond. Please try again.',
  };
  return (
    messages[failure?.serverCode ?? ''] ??
    messages[failure?.code ?? ''] ??
    (failure?.status && failure.status >= 500
      ? 'CurrencyAI is temporarily unavailable. Please try again.'
      : fallback)
  );
}
