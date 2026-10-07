'use client';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, ApiError } from '@/services/api';
import { useAuth } from '@/components/Providers';
import { Loading } from '@/components/States';
import { exchangeOAuthCodeOnce } from '@/lib/oauthExchangeGuard';

const safeErrors: Record<string, string> = {
  ACCOUNT_LINK_REQUIRED: 'An account already exists with this email. Sign in with your existing CurrencyAI email account. Provider linking is not available yet.',
  OAUTH_PROVIDER_UNAVAILABLE: 'That sign-in option is temporarily unavailable. Try again later or continue with email.',
  OAUTH_STATE_INVALID: 'This sign-in session expired or could not be verified. Start again from CurrencyAI.',
  OAUTH_IDENTITY_INVALID: 'The provider could not verify your sign-in. Try again or continue with email.',
  OAUTH_EXCHANGE_INVALID: 'This sign-in link expired or was already used. Start again from CurrencyAI.',
};
export default function OAuthCallbackPage() {
  return <Suspense fallback={<main className="oauth-callback page-width"><section className="form-card"><p>Finishing your secure sign-in…</p></section></main>}><OAuthCallbackContent /></Suspense>;
}
function OAuthCallbackContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { refresh } = useAuth();
  const [message, setMessage] = useState('Finishing your secure sign-in…');
  const [error, setError] = useState('');
  const [callback] = useState(() => ({ code: params.get('code'), errorCode: params.get('error') }));
  const code = callback.code;
  const errorCode = callback.errorCode;
  const callbackError = errorCode
    ? safeErrors[errorCode] ?? 'Sign-in could not be completed. Try again or continue with email.'
    : !code || code.length > 256
      ? safeErrors.OAUTH_EXCHANGE_INVALID!
      : '';
  useEffect(() => {
    window.history.replaceState({}, '', '/auth/oauth/callback');
    if (callbackError || !code) return;
    let active = true;
    void exchangeOAuthCodeOnce(code, () => api.oauthExchange(code)).then(async (result) => {
      if (!active) return;
      await refresh();
      router.replace(result.firstLogin ? '/settings/accessibility?welcome=1' : '/dashboard');
    }).catch((cause: unknown) => {
      if (!active) return;
      setMessage('');
      setError(cause instanceof ApiError ? cause.message : 'Sign-in could not be completed. Try again or continue with email.');
    });
    return () => { active = false; };
  }, [callbackError, code, refresh, router]);
  const visibleError = error || callbackError;
  return <main className="oauth-callback page-width" aria-live="polite">
    <section className="form-card">
      {visibleError ? <><h1>Sign-in needs another step</h1><p role="alert">{visibleError}</p><div className="button-row"><Link className="button primary" href="/login">Continue to login</Link><Link className="button secondary" href="/signup">Create account</Link></div></> : <><Loading message={message} /><p>Your provider credentials stay with the provider; CurrencyAI receives only a verified identity.</p></>}
    </section>
  </main>;
}
