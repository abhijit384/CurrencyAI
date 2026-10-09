'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/Providers';
import { Protected } from './Protected';
import { api } from '@/services/api';
import type { History } from '@/lib/contracts';
import { statusLabel } from '@/lib/contracts';
import { Loading, ErrorState, EmptyState } from '@/components/States';
import { Icon } from '@/components/Icon';
import { greeting } from '@/lib/greeting';
function HistoryItem({ item, onDelete }: { item: History['history'][number]; onDelete?: () => void }) {
  return (
    <article className="history-item">
      <div>
        <strong>{item.denomination ? '₹' + item.denomination : 'Unresolved note'}</strong>
        <time dateTime={item.createdAt}>
          {new Date(item.createdAt).toLocaleString(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </time>
      </div>
      <span className={'badge ' + item.status}>{statusLabel(item.status)}</span>
      {item.reasons.length > 0 && <p>{item.reasons[0]}</p>}
      {onDelete && <button type="button" className="button ghost small history-delete" onClick={onDelete}>Delete scan</button>}
    </article>
  );
}
function useHistory() {
  const [data, setData] = useState<History | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const changed = () => setRevision(value => value + 1);
    window.addEventListener('currencyai-history', changed);
    return () => window.removeEventListener('currencyai-history', changed);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    api
      .history(controller.signal)
      .then(setData)
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : 'History is unavailable.');
      });
    return () => controller.abort();
  }, [revision]);
  return {
    data,
    error,
    retry: () => {
      setError('');
      setRevision((v) => v + 1);
    },
    deleteItem: async (id: string) => {
      await api.deleteHistoryItem(id);
      setRevision((value) => value + 1);
    },
    deleteAll: async () => {
      await api.clearHistory();
      setRevision((value) => value + 1);
    },
  };
}
export function Dashboard() {
  return (
    <Protected>
      <DashboardContent />
    </Protected>
  );
}
function DashboardContent() {
  const { user } = useAuth();
  const { data, error, retry } = useHistory();
  return (
    <div className="content-page page-width">
      <div className="account-heading">
        <div>
          <p className="eyebrow">YOUR CURRENCYAI</p>
          <h1>{greeting(user?.name)}.</h1>
          <p>Your everyday assistance, ready when you are.</p>
        </div>
        <Link className="text-link" href="/settings/accessibility">
          <Icon name="voice" /> Accessibility settings
        </Link>
      </div>
      <div className="dashboard-grid">
        <section className="quick-scan">
          <p className="eyebrow">START HERE</p>
          <h2>
            One photo.
            <br />A clear next step.
          </h2>
          <p>Capture or upload an Indian currency note.</p>
          <Link href="/scan" className="button primary">
            <Icon name="scan" /> Quick scan <Icon name="arrow" />
          </Link>
        </section>
        <div className="stat-grid">
          <div className="stat">
            <p>Total saved scans</p>
            <strong>{data ? data.total : '—'}</strong>
            <p>Your actual account history</p>
          </div>
          <div className="stat">
            <p>Latest denomination</p>
            <strong>
              {data?.history[0]?.denomination ? '₹' + data.history[0].denomination : '—'}
            </strong>
            <p>{data?.history[0] ? statusLabel(data.history[0].status) : 'No scan yet'}</p>
          </div>
          <div className="stat">
            <Icon name="voice" />
            <p>
              <Link href="/settings/accessibility">Make it comfortable →</Link>
            </p>
          </div>
          <div className="stat">
            <Icon name="history" />
            <p>
              <Link href="/history">Your scan history →</Link>
            </p>
          </div>
        </div>
      </div>
      <section className="dashboard-iphone-install" aria-labelledby="dashboard-iphone-title">
        <div>
          <p className="eyebrow">FOR IPHONE</p>
          <h2 id="dashboard-iphone-title">Keep CurrencyAI on your Home Screen.</h2>
          <p>Open CurrencyAI in Safari and follow our illustrated steps to add the web app.</p>
        </div>
        <Link href="/iphone#iphone-install" className="button secondary">
          Add to Home Screen <Icon name="arrow" />
        </Link>
      </section>
      <section className="account-section">
        <div className="section-heading">
          <h2>Recent scans</h2>
          <Link className="text-link" href="/history">
            View all <Icon name="arrow" />
          </Link>
        </div>
        {error ? (
          <ErrorState message={error} retry={retry} />
        ) : !data ? (
          <Loading message="Loading your recent scans…" />
        ) : data.history.length ? (
          <div className="history-list">
            {data.history.slice(0, 3).map((item) => (
              <HistoryItem item={item} key={item.id} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="Your first result starts here."
            copy="Scan a note, then choose Save Result to add it to your private history."
            href="/scan"
          />
        )}
      </section>
    </div>
  );
}
export function HistoryPage() {
  return (
    <Protected>
      <HistoryContent />
    </Protected>
  );
}
function HistoryContent() {
  const { data, error, retry, deleteItem, deleteAll } = useHistory();
  const [status, setStatus] = useState('all');
  const [denomination, setDenomination] = useState('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const items =
    data?.history.filter(
      (i) =>
        (status === 'all' || i.status === status) &&
        (denomination === 'all' || i.denomination === denomination),
    ) ?? [];
  const clearAll = useCallback(async () => {
    try { await deleteAll(); setConfirmClear(false); }
    catch { retry(); }
  }, [deleteAll, retry]);
  useEffect(() => {
    const onVoiceAction = (event: Event) => {
      const action = (event as CustomEvent<{ action?: string }>).detail?.action;
      if (action === 'refresh-history') retry();
      else if (action === 'request-delete-history') {
        if (data?.history.length) setConfirmClear(true);
      } else if (action === 'confirm-delete-history') {
        if (confirmClear && data?.history.length) void clearAll();
      } else if (action === 'cancel-delete-history') setConfirmClear(false);
    };
    window.addEventListener('currencyai-voice-action', onVoiceAction);
    return () => window.removeEventListener('currencyai-voice-action', onVoiceAction);
  }, [data?.history.length, confirmClear, clearAll, retry]);
  return (
    <div className="content-page page-width">
      <div className="account-heading">
        <div>
          <p className="eyebrow">CURRENCYAI / YOUR HISTORY</p>
          <h1>A record of your results.</h1>
          <p>The latest 100 saved scans, from your CurrencyAI account.</p>
        </div>
        <div className="button-row">
          {data?.history.length ? <button className="button danger small" type="button" onClick={() => setConfirmClear(true)}>Clear history</button> : null}
          <Link href="/scan" className="button primary">New scan <Icon name="arrow" /></Link>
        </div>
      </div>
      {confirmClear && (
        <section className="glass-card history-clear-confirm" role="alertdialog" aria-labelledby="history-clear-title" aria-describedby="history-clear-copy">
          <h2 id="history-clear-title">Delete all saved scan history?</h2>
          <p id="history-clear-copy">This permanently removes every saved scan from your account.</p>
          <div className="button-row">
            <button className="button danger" type="button" onClick={() => void clearAll()}>Confirm delete history</button>
            <button className="button secondary" type="button" onClick={() => setConfirmClear(false)}>Keep my history</button>
          </div>
        </section>
      )}
      <div className="filters">
        <label htmlFor="status-filter">
          Assessment
          <select
            className="filter-select"
            id="status-filter"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">All results</option>
            {['REAL', 'FAKE', 'SPECIMEN', 'UNABLE_TO_VERIFY', 'INVALID'].map((s) => (
              <option key={s} value={s}>
                {s.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor="denomination-filter">
          Denomination
          <select
            className="filter-select"
            id="denomination-filter"
            value={denomination}
            onChange={(e) => setDenomination(e.target.value)}
          >
            <option value="all">All denominations</option>
            {[10, 20, 50, 100, 200, 500].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      {error ? (
        <ErrorState message={error} retry={retry} />
      ) : !data ? (
        <Loading message="Loading scan history…" />
      ) : items.length ? (
        <div className="history-list">
          {items.map((item) => (
            <HistoryItem key={item.id} item={item} onDelete={async () => {
              if (!window.confirm('Delete this saved scan? This cannot be undone.')) return;
              try { await deleteItem(item.id); } catch { retry(); }
            }} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No results here yet."
          copy="Try another filter or scan your first note."
          href="/scan"
        />
      )}
      <p className="fine-print" style={{ marginTop: 25 }}>
        Some older Android records did not save visual assessment details. Those records cannot
        establish a REAL/FAKE result here.
      </p>
    </div>
  );
}
export function Profile() {
  const { user, refresh } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [name, setName] = useState(user?.name ?? '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber ?? '');
  const [dateOfBirth, setDateOfBirth] = useState(user?.dateOfBirth ?? '');
  const [deletionBusy, setDeletionBusy] = useState(false);
  const [deletionError, setDeletionError] = useState('');
  const [deletionChallenge, setDeletionChallenge] = useState<Awaited<ReturnType<typeof api.requestAccountDeletion>> | null>(null);
  const [deletionCode, setDeletionCode] = useState('');
  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.updateProfile(name, phoneNumber, dateOfBirth);
      await refresh();
      setNotice('Your profile details have been saved. No phone verification code was sent.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your profile.');
    } finally {
      setBusy(false);
    }
  };
  const requestDeletion = async () => {
    if (!window.confirm('Permanently delete your CurrencyAI account and associated account data? This cannot be undone.')) return;
    setDeletionBusy(true);
    setDeletionError('');
    try {
      const challenge = await api.requestAccountDeletion();
      setDeletionChallenge(challenge);
      setDeletionCode('');
    } catch (cause) {
      setDeletionError(cause instanceof Error ? cause.message : 'We could not send the confirmation email.');
    } finally {
      setDeletionBusy(false);
    }
  };
  const confirmDeletion = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!deletionChallenge) return;
    setDeletionBusy(true);
    setDeletionError('');
    try {
      const result = await api.confirmAccountDeletion(deletionChallenge.challengeId, deletionCode);
      if (result.ok) {
        await refresh();
        router.replace('/');
      }
    } catch (cause) {
      setDeletionError(cause instanceof Error ? cause.message : 'The account could not be deleted.');
    } finally {
      setDeletionBusy(false);
    }
  };
  return (
    <Protected>
      <div className="content-page page-width">
        <div className="page-title">
          <p className="eyebrow">CURRENCYAI / PROFILE</p>
          <h1>Your account.</h1>
          <p>Your existing CurrencyAI account, shared with Android.</p>
        </div>
        <section className="glass-card">
          <form className="profile-form" onSubmit={(event) => void save(event)} aria-busy={busy}>
            <div className="field">
              <label htmlFor="profile-name">Full name</label>
              <input id="profile-name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={80} required />
            </div>
            <div className="field">
              <label htmlFor="profile-phone">Indian mobile number</label>
              <input id="profile-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 9876543210" pattern="(?:[+]91[ ]?|91)?[6-9][0-9]{9}" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} required />
              <small>Unique to your account. We do not send phone verification codes.</small>
            </div>
            <div className="field">
              <label htmlFor="profile-dob">Date of birth</label>
              <input id="profile-dob" type="date" autoComplete="bday" max={new Date().toISOString().slice(0, 10)} value={dateOfBirth} onChange={(event) => setDateOfBirth(event.target.value)} required />
            </div>
            {error && <p className="error-state" role="alert">{error}</p>}
            {notice && <p className="success-state" role="status">{notice}</p>}
            <button className="button primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save profile details'}
            </button>
          </form>
          <dl className="profile-dl">
            <dt>Email</dt>
            <dd>{user?.email}</dd>
            <dt>Verification</dt>
            <dd>{user?.emailVerified ? 'Email verified' : 'Not verified'}</dd>
          </dl>
          <Link className="text-link" href="/forgot-password">
            Reset your password <Icon name="arrow" />
          </Link>
        </section>
        <section className="glass-card profile-delete-card" id="delete-account" aria-labelledby="delete-account-title">
          <div>
            <p className="eyebrow">ACCOUNT CONTROL</p>
            <h2 id="delete-account-title">Delete your account</h2>
            <p>Request permanent account deletion. We’ll send a confirmation code to your verified email before removing the account.</p>
          </div>
          {!deletionChallenge ? (
            <button type="button" className="button danger" onClick={() => void requestDeletion()} disabled={deletionBusy}>
              {deletionBusy ? 'Sending confirmation…' : 'Request account deletion'}
            </button>
          ) : (
            <form className="profile-delete-confirm" onSubmit={(event) => void confirmDeletion(event)} aria-busy={deletionBusy}>
              <p>Enter the code sent to <strong>{deletionChallenge.emailHint}</strong>. It expires in {Math.ceil(deletionChallenge.expiresInSeconds / 60)} minutes.</p>
              <label className="field" htmlFor="delete-account-code">Email confirmation code</label>
              <input id="delete-account-code" className="profile-delete-code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={deletionCode} onChange={(event) => setDeletionCode(event.target.value.replace(/\D/g, '').slice(0, 6))} />
              <div className="profile-delete-actions">
                <button type="submit" className="button danger" disabled={deletionBusy || deletionCode.length !== 6}>{deletionBusy ? 'Deleting…' : 'Confirm permanent deletion'}</button>
                <button type="button" className="button ghost" onClick={() => { setDeletionChallenge(null); setDeletionCode(''); setDeletionError(''); }} disabled={deletionBusy}>Cancel</button>
              </div>
            </form>
          )}
          {deletionError && <p className="error-state" role="alert">{deletionError}</p>}
        </section>
      </div>
    </Protected>
  );
}
export function Settings() {
  return (
    <Protected>
      <div className="content-page page-width">
        <div className="page-title">
          <p className="eyebrow">CURRENCYAI / SETTINGS</p>
          <h1>Make it yours.</h1>
          <p>Set up an experience that works for you.</p>
        </div>
        <div className="article-grid">
          {[
            [
              'Accessibility',
              'Voice, motion, contrast and interface size.',
              '/settings/accessibility',
            ],
            ['Your profile', 'View your verified CurrencyAI account.', '/profile'],
            ['Password', 'Recover access with an email verification code.', '/forgot-password'],
            ['Privacy', 'Understand how account and scan information is used.', '/privacy'],
            [
              'Help & Support',
              'Chat with CurrencyAI first, then review an AI-prepared support case if needed.',
              '/customer-care',
            ],
          ].map(([title, copy, href]) => (
            <section className="glass-card" key={title}>
              <h2>{title}</h2>
              <p>{copy}</p>
              <Link className="text-link" href={href!}>
                Open {title?.toLowerCase()} <Icon name="arrow" />
              </Link>
            </section>
          ))}
        </div>
      </div>
    </Protected>
  );
}
