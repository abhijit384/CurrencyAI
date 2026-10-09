'use client';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, ApiError } from '@/services/api';
import { useAuth } from '@/components/Providers';
import { Loading } from '@/components/States';
import { missingProfileFields } from '@/lib/profileCompletion';

const destinations = new Set([
  '/dashboard',
  '/scan',
  '/history',
  '/profile',
  '/settings',
  '/settings/accessibility',
  '/customer-care',
]);
const fieldsFrom = (value: string | null) => {
  const fields = value?.split(',').filter((field) => field === 'phoneNumber' || field === 'dateOfBirth') ?? [];
  return fields.length ? [...new Set(fields)] : ['phoneNumber', 'dateOfBirth'];
};
const localToday = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export default function CompleteProfilePage() {
  return <Suspense fallback={<main className="content-page page-width"><Loading message="Loading profile completion…" /></main>}><CompleteProfileContent /></Suspense>;
}

function CompleteProfileContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, refresh, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState(() => fieldsFrom(params.get('fields')));
  const needed = user ? missingProfileFields(user) : fields;
  const neededSet = new Set(needed);
  const destinationParam = params.get('returnTo') ?? '';
  const destination = destinations.has(destinationParam) ? destinationParam : '/dashboard';

  useEffect(() => {
    if (!loading && user && needed.length === 0) router.replace(destination);
  }, [loading, user, needed.length, router, destination]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (user) {
        await api.updateProfile(
          user.name,
          neededSet.has('phoneNumber') ? phoneNumber : user.phoneNumber!,
          neededSet.has('dateOfBirth') ? dateOfBirth : user.dateOfBirth!,
        );
        await refresh();
        router.replace(destination);
      } else {
        await api.login(
          email,
          password,
          neededSet.has('phoneNumber') ? phoneNumber : undefined,
          neededSet.has('dateOfBirth') ? dateOfBirth : undefined,
        );
        setPassword('');
        router.push('/verify');
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'PROFILE_DETAILS_REQUIRED') {
        const details = cause.details as { missingFields?: unknown } | undefined;
        if (Array.isArray(details?.missingFields)) setFields(fieldsFrom(details.missingFields.join(',')));
      }
      setError(cause instanceof Error ? cause.message : 'Profile details could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <main className="content-page page-width"><Loading message="Checking your account…" /></main>;
  return (
    <main className="profile-completion-page page-width">
      <div className="profile-completion-visual" aria-hidden="true"><span>₹</span><i /><i /><i /></div>
      <section className="form-card profile-completion-card">
        <p className="eyebrow">CURRENCYAI / ONE-TIME PROFILE SETUP</p>
        <h1>{user ? 'Complete your profile.' : 'A few details before you continue.'}</h1>
        <p>{user
          ? 'Add only the missing information to unlock your CurrencyAI account.'
          : 'This existing account needs its missing profile details. Your email code verifies the update; we never send a phone code.'}</p>
        {user && <div className="profile-completion-email"><strong>{user.name}</strong><span>{user.email}</span></div>}
        <form className="profile-form" onSubmit={(event) => void submit(event)} aria-busy={busy}>
          {!user && <>
            <div className="field"><label htmlFor="completion-email">Email address</label><input id="completion-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div>
            <div className="field"><label htmlFor="completion-password">Account password</label><input id="completion-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></div>
          </>}
          {neededSet.has('phoneNumber') && <div className="field">
            <label htmlFor="completion-phone">Indian mobile number</label>
            <input id="completion-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" pattern="(?:\\+?91[ -]?)?[6-9][0-9 -]{8,12}" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} required />
            <small>Stored in a consistent +91 format. No phone verification code is sent.</small>
          </div>}
          {neededSet.has('dateOfBirth') && <div className="field">
            <label htmlFor="completion-dob">Date of birth</label>
            <input id="completion-dob" type="date" autoComplete="bday" max={localToday()} value={dateOfBirth} onChange={(event) => setDateOfBirth(event.target.value)} required />
          </div>}
          {error && <p className="error-state" role="alert">{error}</p>}
          <button className="button primary" disabled={busy}>{busy ? 'Saving securely…' : user ? 'Save and continue' : 'Continue to email verification'}</button>
        </form>
        {!user && <p className="fine-print">Your details are saved only after the email verification code is accepted.</p>}
      </section>
    </main>
  );
}
