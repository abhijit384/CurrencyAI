'use client';
import { useState } from 'react';

const startPath = (provider: 'google' | 'microsoft') =>
  `/api/currency/auth/oauth/${provider}/start?client=web`;

function ProviderMark({ provider }: { provider: 'google' | 'microsoft' }) {
  if (provider === 'microsoft') return <span className="microsoft-mark" aria-hidden="true"><i /><i /><i /><i /></span>;
  return <svg aria-hidden="true" viewBox="0 0 48 48" width="20" height="20"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.7 6-15Z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.7-5.1c-1.8 1.2-4.1 2-6.8 2-5.2 0-9.6-3.5-11.1-8.2H6v5.3A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.9 27.8a12 12 0 0 1 0-7.6v-5.3H6a20 20 0 0 0 0 18.2l6.9-5.3Z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.9-5.9C34.1 5.8 29.5 4 24 4A20 20 0 0 0 6 14.9l6.9 5.3C14.4 15.5 18.8 12 24 12Z"/></svg>;
}

export function ProviderButtons({ mode }: { mode: 'login' | 'signup' }) {
  const [busy, setBusy] = useState<'google' | 'microsoft' | null>(null);
  const launch = (provider: 'google' | 'microsoft') => {
    if (busy) return;
    setBusy(provider);
    window.location.assign(startPath(provider));
  };
  return <div className="oauth-options" aria-label="Other ways to continue">
    <button type="button" className="oauth-button" disabled={busy !== null} onClick={() => launch('google')} aria-label="Continue with Google">
      <ProviderMark provider="google" />{busy === 'google' ? 'Opening Google…' : 'Continue with Google'}
    </button>
    <button type="button" className="oauth-button" disabled={busy !== null} onClick={() => launch('microsoft')} aria-label="Continue with Microsoft">
      <ProviderMark provider="microsoft" />{busy === 'microsoft' ? 'Opening Microsoft…' : 'Continue with Microsoft'}
    </button>
    <div className="oauth-divider"><span>or continue with email</span></div>
    <span className="sr-only">Email and password sign-in remains available below.</span>
    <span className="sr-only">{mode === 'signup' ? 'Email signup' : 'Email login'}</span>
  </div>;
}
