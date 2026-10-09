'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { api } from '@/services/api';
import { useAuth } from '@/components/Providers';

const faqs = [
  { question: 'Which Indian banknotes can CurrencyAI identify?', answer: 'CurrencyAI supports ₹10, ₹20, ₹50, ₹100, ₹200 and ₹500 notes. ₹2000 is treated as unsupported. The result is an automated visual assessment, not a guarantee of authenticity.' },
  { question: 'Why does a scan say “Unable to verify”?', answer: 'The image may be unclear, the visible evidence may not agree, or the analysis service may be temporarily unavailable. Retake the photo in even light, keep the whole note in frame, and avoid glare. An uncertain result is not a REAL or FAKE verdict.' },
  { question: 'How do I get a sharper scan?', answer: 'Place one note on a plain contrasting surface, keep it flat, include all four edges, hold the camera steady, and use bright indirect light. Avoid shadows, reflections, fingers over printed details, and multiple notes in one image.' },
  { question: 'Can CurrencyAI guarantee that a note is genuine?', answer: 'No. CurrencyAI provides automated visual assistance only. It cannot inspect tactile, ultraviolet, infrared, machine-readable, or other features that are not visible in your image.' },
  { question: 'How do I save or remove a scan from history?', answer: 'Save an eligible result from the result screen. Open History to remove an individual saved scan or clear your saved history.' },
  { question: 'Why am I asked to complete my profile?', answer: 'Existing accounts missing a valid date of birth or Indian mobile number are asked to add only the missing details. Email verification confirms the update. CurrencyAI does not send phone verification codes.' },
  { question: 'How can I recover my account?', answer: 'Choose Forgot password on the login page and follow the email verification steps. If you cannot access the account email, send a customer-care ticket with a reply address you can use.' },
  { question: 'How do I enable voice guidance?', answer: 'Use the Voice control in the website header. Your browser must allow speech output; you can also use your device screen reader and keyboard navigation.' },
  { question: 'What happens to a support ticket?', answer: 'CurrencyAI creates a unique case ID and sends the message to customer care. Keep the case ID so you can refer to the same request in a follow-up.' },
];
const categories = [
  ['account', 'Account and sign-in'], ['scan', 'Scanning and results'], ['accessibility', 'Accessibility'],
  ['privacy', 'Privacy'], ['technical', 'Technical issue'], ['other', 'Something else'],
] as const;

export default function CustomerCarePage() {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [name, setName] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const formName = name ?? user?.name ?? '';
  const formEmail = email ?? user?.email ?? '';
  const [category, setCategory] = useState<(typeof categories)[number][0]>('technical');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [caseId, setCaseId] = useState('');

  const visibleFaqs = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return faqs;
    return faqs.filter((item) => words.every((word) => `${item.question} ${item.answer}`.toLowerCase().includes(word)));
  }, [query]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setCaseId('');
    try {
      const result = await api.supportTicket({ name: formName, email: formEmail, category, message });
      setCaseId(result.caseId);
      setMessage('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your ticket could not be sent. Try again shortly.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="content-page page-width customer-care-page">
      <header className="customer-care-hero glass-card">
        <div className="customer-care-orb" aria-hidden="true"><span>CAI</span><i /><i /></div>
        <div>
          <p className="eyebrow">CURRENCYAI / CUSTOMER CARE</p>
          <h1>How can we help?</h1>
          <p>Search trusted CurrencyAI answers first. If you still need help, send a private support ticket and keep its case ID.</p>
        </div>
      </header>

      <section className="customer-care-section" aria-labelledby="faq-heading">
        <div className="section-heading customer-care-section-heading">
          <div><p className="eyebrow">QUICK ANSWERS</p><h2 id="faq-heading">CurrencyAI help desk.</h2></div>
          <label className="customer-care-search"><span className="sr-only">Search help topics</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a question…" type="search" /></label>
        </div>
        <div className="customer-care-faq-list">
          {visibleFaqs.length ? visibleFaqs.map((faq) => (
            <details className="customer-care-faq glass-card" key={faq.question}>
              <summary><span>{faq.question}</span><b aria-hidden="true">+</b></summary>
              <p>{faq.answer}</p>
            </details>
          )) : <p className="customer-care-empty">No matching answer yet. Send us a ticket and we’ll help you directly.</p>}
        </div>
      </section>

      <section className="customer-care-ticket glass-card" id="contact-support" aria-labelledby="ticket-heading">
        <div className="customer-care-ticket-copy">
          <p className="eyebrow">STILL NEED A PERSON?</p>
          <h2 id="ticket-heading">Create a support case.</h2>
          <p>Tell us what happened. We’ll assign a unique case ID that you can use in follow-up messages.</p>
          <div className="customer-care-route"><span aria-hidden="true">✦</span><div><strong>Private email support</strong><small>Your message goes to CurrencyAI customer care.</small></div></div>
        </div>
        <form className="customer-care-form" onSubmit={(event) => void submit(event)} aria-busy={busy}>
          <div className="customer-care-form-grid">
            <label className="field"><span>Your name</span><input autoComplete="name" maxLength={80} minLength={2} required value={formName} onChange={(event) => setName(event.target.value)} /></label>
            <label className="field"><span>Reply email</span><input autoComplete="email" maxLength={254} required type="email" value={formEmail} onChange={(event) => setEmail(event.target.value)} /></label>
          </div>
          <label className="field"><span>What do you need help with?</span><select value={category} onChange={(event) => setCategory(event.target.value as typeof category)}>{categories.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
          <label className="field"><span>How can we help?</span><textarea minLength={15} maxLength={4000} rows={5} required value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Describe the issue. Please don’t include passwords or verification codes." /></label>
          {error && <p className="error-state" role="alert">{error}</p>}
          {caseId && <div className="customer-care-success" role="status"><strong>Ticket received</strong><span>Your case ID is <code>{caseId}</code>. Keep it for follow-up.</span></div>}
          <button className="button primary" type="submit" disabled={busy}>{busy ? 'Sending securely…' : 'Send support ticket'}</button>
          <small className="customer-care-privacy">Never include your password, one-time code, or payment details.</small>
        </form>
      </section>
    </div>
  );
}
