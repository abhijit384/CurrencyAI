'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/services/api';
import { useAuth } from '@/components/Providers';
import { Icon } from '@/components/Icon';
import { Loading } from '@/components/States';
import { useWebVoice } from '@/components/WebVoiceGuidanceProvider';
import { ProviderButtons } from './ProviderButtons';
import { missingProfileFields } from '@/lib/profileCompletion';
export type AuthMode = 'login' | 'signup' | 'verify' | 'forgot-password' | 'reset-password';
const titles: Record<AuthMode, string> = {
  login: 'Welcome back.',
  signup: 'Create your account.',
  verify: 'Check your email.',
  'forgot-password': 'Let’s get you back in.',
  'reset-password': 'A fresh start.',
};
function PasswordField({
  name,
  label,
  confirm = false,
}: {
  name: string;
  label: string;
  confirm?: boolean;
}) {
  const [show, setShow] = useState(false);
  const [length, setLength] = useState(0);
  const [strength, setStrength] = useState('Enter a password');
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <div className="password-field">
        <input
          id={name}
          name={name}
          type={show ? 'text' : 'password'}
          autoComplete={name === 'loginPassword' ? 'current-password' : 'new-password'}
          minLength={name === 'loginPassword' ? 1 : 8}
          maxLength={128}
          required
          onChange={(e) => {
            const value = e.target.value;
            setLength(value.length);
            const diversity = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((pattern) =>
              pattern.test(value),
            ).length;
            setStrength(
              value.length < 8
                ? 'Needs more length'
                : value.length >= 16 || (value.length >= 12 && diversity >= 3)
                  ? 'Stronger'
                  : 'Fair — a longer passphrase helps',
            );
          }}
        />
        <button
          type="button"
          aria-label={(show ? 'Hide ' : 'Show ') + label.toLowerCase()}
          aria-pressed={show}
          onClick={() => setShow(!show)}
        >
          <Icon name="eye" />
        </button>
      </div>
      {name !== 'loginPassword' && !confirm && (
        <>
          <small>8–128 characters. Longer passwords are recommended.</small>
          <div className="password-strength" aria-hidden="true">
            <span style={{ width: Math.min(100, (length / 16) * 100) + '%' }} />
          </div>
          <small>
            Password strength guide: {strength}. This is a simple guide, not a security guarantee.
          </small>
        </>
      )}
    </div>
  );
}
export function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const { announceStep } = useWebVoice();
  const { refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [matchLabel, setMatchLabel] = useState('');
  const [challenge, setChallenge] = useState<{
    emailHint: string;
    purpose: string;
    expiresAt: number;
    resendAt: number;
    firstLogin?: boolean;
  } | null>(null);
  const [now, setNow] = useState(0);
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (mode === 'verify') {
      let active = true;
      api
        .challenge()
        .then((c) => {
          if (active) {
            setChallenge(c);
            setNow(Date.now());
          }
        })
        .catch((e) => {
          if (active) setError(e instanceof Error ? e.message : 'Start login or signup again.');
        });
      const timer = setInterval(() => setNow(Date.now()), 1000);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }
  }, [mode]);
  useEffect(() => {
    if (error) {
      alert.current?.focus();
      announceStep(
        'This account action could not be completed. Please check the form and try again.',
        mode + ':error:' + error,
      );
    }
  }, [error, mode, announceStep]);
  useEffect(() => {
    if (success)
      announceStep(
        mode === 'reset-password'
          ? 'Your password has been updated.'
          : 'A new verification code has been sent.',
        mode + ':success:' + success,
      );
  }, [success, mode, announceStep]);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const form = e.currentTarget;
    const data = new FormData(form);
    const text = (key: string) => String(data.get(key) ?? '');
    if (
      (mode === 'signup' || mode === 'reset-password') &&
      text('password') !== text('confirmPassword')
    ) {
      setError('Passwords must match.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        await api.login(text('email'), text('loginPassword'));
        router.push('/verify');
      } else if (mode === 'signup') {
        await api.signup(text('name'), text('email'), text('password'), text('phoneNumber'), text('dateOfBirth'));
        router.push('/verify');
      } else if (mode === 'forgot-password') {
        await api.forgot(text('email'));
        router.push('/verify');
      } else if (mode === 'verify') {
        const result = await api.verify(text('code'));
        if (result.reset) router.push('/reset-password');
        else {
          const verifiedUser = await refresh();
          const missingFields = missingProfileFields(verifiedUser);
          if (missingFields.length) {
            const returnTo = result.firstLogin ? '/settings/accessibility' : '/dashboard';
            const query = new URLSearchParams({ fields: missingFields.join(','), returnTo });
            router.replace('/complete-profile?' + query.toString());
          } else {
            router.push(result.firstLogin ? '/settings/accessibility?welcome=1' : '/dashboard');
          }
        }
      } else {
        const result = await api.reset(text('password'), text('confirmPassword'));
        setSuccess(result.message);
        form.reset();
        setMatchLabel('');
      }
    } catch (error) {
      if (mode === 'login' && error instanceof ApiError && error.code === 'PROFILE_DETAILS_REQUIRED') {
        const details = error.details as { missingFields?: unknown } | undefined;
        const missingFields = Array.isArray(details?.missingFields)
          ? details.missingFields.filter((field): field is 'phoneNumber' | 'dateOfBirth' => field === 'phoneNumber' || field === 'dateOfBirth')
          : ['phoneNumber', 'dateOfBirth'];
        router.push('/complete-profile?fields=' + encodeURIComponent(missingFields.join(',')));
        return;
      }
      setError(error instanceof Error ? error.message : 'This action could not be completed.');
    } finally {
      setBusy(false);
    }
  };
  const resend = async () => {
    setBusy(true);
    setError('');
    try {
      const c = await api.resend();
      setChallenge((prev) =>
        prev
          ? {
              ...prev,
              expiresAt: Date.now() + c.expiresInSeconds * 1000,
              resendAt: Date.now() + c.resendAvailableInSeconds * 1000,
            }
          : null,
      );
      setSuccess('A new verification code has been sent.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not resend the code.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="form-page page-width">
      <aside className="auth-aside">
        <p className="eyebrow">CURRENCYAI / YOUR ACCOUNT</p>
        <h1>
          Everyday assistance.
          <br />
          Made personal.
        </h1>
        <p>Your scans, accessible preferences and clear results, in one familiar place.</p>
        <div className="assist-visual" aria-hidden="true">
          <div className="assist-orb">
            <Icon name="lock" />
          </div>
          <span className="assist-chip">Verified by email</span>
        </div>
      </aside>
      <section className="form-card">
        <h2>{titles[mode]}</h2>
        <p>
          {mode === 'verify'
            ? challenge
              ? 'Enter the 6-digit code sent to ' + challenge.emailHint + '.'
              : 'Use the code from your email.'
            : mode === 'forgot-password'
              ? 'We’ll email a code if your account can be recovered.'
              : 'Accessible assistance starts here.'}
        </p>
        {(mode === 'login' || mode === 'signup') && <ProviderButtons mode={mode} />}
        {mode === 'verify' && !challenge && !error ? (
          <Loading message="Loading verification…" />
        ) : (
          <form
            method="post"
            onSubmit={submit}
            aria-busy={busy}
            onChange={(e) => {
              const password = e.currentTarget.elements.namedItem('password');
              const confirmation = e.currentTarget.elements.namedItem('confirmPassword');
              if (password instanceof HTMLInputElement && confirmation instanceof HTMLInputElement)
                setMatchLabel(
                  confirmation.value
                    ? password.value === confirmation.value
                      ? 'Passwords match.'
                      : 'Passwords do not match yet.'
                    : '',
                );
            }}
          >
            {mode === 'signup' && (
              <div className="field">
                <label htmlFor="name">Full name</label>
                <input
                  id="name"
                  name="name"
                  autoComplete="name"
                  minLength={2}
                  maxLength={80}
                  required
                />
              </div>
            )}
            {['login', 'signup', 'forgot-password'].includes(mode) && (
              <div className="field">
                <label htmlFor="email">Email address</label>
                <input id="email" name="email" type="email" autoComplete="email" required />
              </div>
            )}
            {mode === 'login' && <PasswordField name="loginPassword" label="Password" />}
            {mode === 'signup' && (
              <div className="field">
                <label htmlFor="phoneNumber">Indian mobile number</label>
                <input
                  id="phoneNumber"
                  name="phoneNumber"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+91 9876543210"
                  pattern="(?:[+]91[ ]?|91[ ]?)?[6-9][0-9]{9}"
                  title="Enter a valid Indian mobile number."
                  required
                />
                <small>Unique to your account. We do not send phone verification codes.</small>
              </div>
            )}
            {mode === 'signup' && (
              <div className="field">
                <label htmlFor="dateOfBirth">Date of birth</label>
                <input
                  id="dateOfBirth"
                  name="dateOfBirth"
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  autoComplete="bday"
                  required
                />
              </div>
            )}
            {['signup', 'reset-password'].includes(mode) && (
              <>
                <PasswordField
                  name="password"
                  label={mode === 'reset-password' ? 'New password' : 'Password'}
                />
                <PasswordField name="confirmPassword" label="Confirm password" confirm />
              </>
            )}
            {mode === 'verify' && (
              <div className="field">
                <label htmlFor="code">Email verification code</label>
                <input
                  className="otp-input"
                  id="code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  minLength={6}
                  maxLength={6}
                  required
                />
                <small>
                  Code expires in{' '}
                  {Math.max(0, Math.ceil(((challenge?.expiresAt ?? now) - now) / 1000))} seconds.
                </small>
              </div>
            )}
            {matchLabel && (
              <p className="fine-print" role="status" style={{ marginBottom: 18 }}>
                {matchLabel}
              </p>
            )}
            {error && (
              <div className="error-state" role="alert" ref={alert} tabIndex={-1}>
                {error}
              </div>
            )}
            {success && (
              <div className="success-state" role="status">
                {success}
              </div>
            )}
            <button className="button primary" disabled={busy || (mode === 'verify' && !challenge)}>
              {busy
                ? 'Please wait…'
                : mode === 'login'
                  ? 'Log in'
                  : mode === 'signup'
                    ? 'Create account'
                    : mode === 'verify'
                      ? 'Verify code'
                      : mode === 'forgot-password'
                        ? 'Send reset code'
                        : 'Update password'}
              {!busy && <Icon name="arrow" />}
            </button>
            {mode === 'verify' && (
              <button
                type="button"
                className="text-link"
                disabled={busy || !challenge || challenge.resendAt > now}
                onClick={() => void resend()}
              >
                Resend code
              </button>
            )}
          </form>
        )}
        <div className="form-footer">
          {mode === 'login' ? (
            <>
              <Link href="/forgot-password">Forgot password?</Link>
              <Link href="/signup">Create account</Link>
            </>
          ) : (
            <>
              <Link href="/login">Back to login</Link>
              <Link href="/privacy">Privacy information</Link>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
