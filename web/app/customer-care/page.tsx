'use client';

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '@/services/api';
import { useAuth } from '@/components/Providers';
import { useWebVoice } from '@/components/WebVoiceGuidanceProvider';
import { BrowserVoiceInput } from '@/components/BrowserVoiceInput';
import { usePreferences } from '@/hooks/usePreferences';
import type { WebVoiceAction } from '@/lib/voiceCommands';

type ChatMessage = { role: 'user' | 'assistant'; content: string };
type TicketDraft = {
  category: 'account' | 'scan' | 'accessibility' | 'privacy' | 'technical' | 'other';
  summary: string;
};

const suggestions = [
  'Which Indian banknotes can CurrencyAI identify?',
  'Why does a scan say Unable to verify?',
  'How do I recover my account?',
  'How do I delete my account?',
  'How do I enable voice guidance?',
];

export default function CustomerCarePage() {
  const { user } = useAuth();
  const { preferences } = usePreferences();
  const { speak, announceStep } = useWebVoice();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [ticketBusy, setTicketBusy] = useState(false);
  const [error, setError] = useState('');
  const [ticketError, setTicketError] = useState('');
  const [ticket, setTicket] = useState<TicketDraft | null>(null);
  const [caseId, setCaseId] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const conversationEnd = useRef<HTMLDivElement>(null);
  const escalationHeading = useRef<HTMLHeadingElement>(null);
  const voiceActionHandler = useRef<(action: WebVoiceAction) => void>(() => {});

  useEffect(() => {
    if (ticket && !caseId) {
      escalationHeading.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      escalationHeading.current?.focus({ preventScroll: true });
    } else {
      conversationEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, ticket, caseId]);

  async function ask(question: string) {
    const content = question.trim();
    if (!content || busy || content.length > 1200) return;
    const next: ChatMessage[] = [...messages, { role: 'user' as const, content }].slice(-10);
    setMessages(next);
    setDraft('');
    setBusy(true);
    setCaseId('');
    setError('');
    setTicket(null);
    setTicketError('');
    try {
      const response = await api.supportAssistantChat(next, preferences.language);
      const escalation = preferences.language === 'hi'
        ? 'यदि इससे समस्या हल न हो, तो ग्राहक सहायता टिकट बनाने के लिए नीचे जाएँ।'
        : preferences.language === 'bn'
          ? 'এতে সমস্যার সমাধান না হলে, গ্রাহক সহায়তার অনুরোধ তৈরি করতে নিচে যান।'
          : 'Scroll down to create a customer care ticket if this does not solve your problem.';
      const assistantContent = response.resolved ? response.answer : `${response.answer} ${escalation}`;
      setMessages((current) => [...current, { role: 'assistant' as const, content: assistantContent }].slice(-20));
      if (!response.resolved) {
        setTicket({ category: response.category, summary: response.ticketSummary });
      }
      speak(assistantContent, `customer-care-answer-${messages.length}`);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The assistant could not reply. Try again shortly.';
      setError(message);
      announceStep('The help assistant is unavailable. Your message was not sent to customer care. Please try again.', `customer-care-error-${messages.length}`);
      setMessages((current) => [
        ...current,
        { role: 'assistant' as const, content: 'I could not reach the help assistant. Your message has not been sent to support. Please try again.' },
      ].slice(-20));
    } finally {
      setBusy(false);
    }
  }

  async function createTicket(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!ticket || ticketBusy) return;
    setTicketBusy(true);
    setTicketError('');
    try {
      const result = await api.supportTicket({
        name: user?.name ?? contactName,
        email: user?.email ?? contactEmail,
        category: ticket.category,
        message: ticket.summary,
      });
      setCaseId(result.caseId);
      setTicket(null);
      const confirmation = result.customerConfirmationSent === true
        ? ' A receipt was sent to your email.'
        : result.customerConfirmationSent === false
          ? ' A confirmation email could not be sent, but customer care received your case.'
          : '';
      const receivedMessage = preferences.language === 'hi'
        ? `आपका सहायता अनुरोध बनाया गया है। केस आईडी ${result.caseId} है। आगे की जानकारी के लिए इसे रखें।${result.customerConfirmationSent === true ? ' रसीद आपके ईमेल पर भेजी गई है।' : result.customerConfirmationSent === false ? ' पुष्टि ईमेल नहीं भेजा जा सका, लेकिन सहायता टीम को आपका अनुरोध मिल गया है।' : ''}`
        : preferences.language === 'bn'
          ? `আপনার সহায়তার অনুরোধ তৈরি হয়েছে। কেস আইডি ${result.caseId}। পরে যোগাযোগের জন্য এটি রাখুন।${result.customerConfirmationSent === true ? ' রসিদ আপনার ইমেলে পাঠানো হয়েছে।' : result.customerConfirmationSent === false ? ' নিশ্চিতকরণ ইমেল পাঠানো যায়নি, তবে সহায়তা দল আপনার অনুরোধ পেয়েছে।' : ''}`
          : `I’ve created a support case for you. Your case ID is ${result.caseId}. Keep it for follow-up.${confirmation}`;
      setMessages((current) => [...current, {
        role: 'assistant' as const,
        content: receivedMessage,
      }].slice(-20));
      speak(receivedMessage, `ticket-received-${result.caseId}`);
    } catch (cause) {
      setTicketError(cause instanceof Error ? cause.message : 'The support case could not be created. Please try again.');
      announceStep('The support case could not be created. Please try again.', `ticket-error-${Date.now()}`);
    } finally {
      setTicketBusy(false);
    }
  }

  useLayoutEffect(() => {
    voiceActionHandler.current = (action) => {
      if (action === 'send-question') {
        if (draft.trim()) void ask(draft);
        else speak(preferences.language === 'hi' ? 'पहले अपना सवाल बोलें या लिखें।' : preferences.language === 'bn' ? 'আগে আপনার প্রশ্ন বলুন বা লিখুন।' : 'Say or type a question first.', `empty-customer-question-${Date.now()}`);
      } else if (action === 'create-support-ticket') {
        if (ticket && (user || (contactName.trim().length >= 2 && contactEmail.includes('@')))) void createTicket();
        else speak(preferences.language === 'hi' ? 'पहले CurrencyAI सहायक से बात करें। सहायता अनुरोध तैयार होने पर आप इसे भेज सकते हैं।' : preferences.language === 'bn' ? 'আগে CurrencyAI সহায়কের সঙ্গে কথা বলুন। সহায়তার অনুরোধ তৈরি হলে পাঠাতে পারবেন।' : 'Ask the CurrencyAI assistant first. You can send a support case after it prepares one.', `ticket-not-ready-${Date.now()}`);
      }
    };
  });
  useEffect(() => {
    const onVoiceAction = (event: Event) => {
      const action = (event as CustomEvent<{ action?: WebVoiceAction }>).detail?.action;
      if (action) voiceActionHandler.current(action);
    };
    window.addEventListener('currencyai-voice-action', onVoiceAction);
    return () => window.removeEventListener('currencyai-voice-action', onVoiceAction);
  }, []);

  return (
    <div className="content-page page-width customer-care-page customer-chat-page">
      <header className="customer-care-hero glass-card">
        <div className="customer-care-orb" aria-hidden="true"><span>CAI</span><i /><i /></div>
        <div>
          <p className="eyebrow">CURRENCYAI / CUSTOMER CARE</p>
          <h1>Ask CurrencyAI.</h1>
          <p>Chat with the CurrencyAI assistants for product help. Their replies are spoken when voice guidance is on. If they can’t resolve your issue, they’ll ask you to scroll down to review and create a customer-care ticket.</p>
        </div>
      </header>

      <section className="customer-chat glass-card" aria-labelledby="assistant-heading">
        <div className="customer-chat-head">
          <div>
            <p className="eyebrow">AI CUSTOMER CARE</p>
            <h2 id="assistant-heading">How can I help?</h2>
          </div>
          <span className="customer-chat-status"><i aria-hidden="true" /> CurrencyAI assistant</span>
        </div>

        <div className="customer-chat-log" role="log" aria-label="Customer care conversation" aria-live="polite" aria-relevant="additions text">
          <div className="customer-chat-message assistant">
            <span className="customer-chat-avatar" aria-hidden="true">C</span>
            <p>{preferences.language === 'hi'
              ? `नमस्ते${user?.name ? ` ${user.name.split(/\s+/)[0]}` : ''}। मैं CurrencyAI खाते, स्कैन, सुलभता और गोपनीयता में मदद कर सकता हूँ। कृपया पासवर्ड या सत्यापन कोड न भेजें।`
              : preferences.language === 'bn'
                ? `নমস্কার${user?.name ? ` ${user.name.split(/\s+/)[0]}` : ''}। CurrencyAI অ্যাকাউন্ট, স্ক্যান, সহজলভ্যতা ও গোপনীয়তায় সাহায্য করতে পারি। পাসওয়ার্ড বা যাচাইকরণ কোড পাঠাবেন না।`
                : `Hello${user?.name ? ` ${user.name.split(/\s+/)[0]}` : ''}. I can help with CurrencyAI accounts, scans, accessibility and privacy. Please don’t send passwords or verification codes.`}</p>
          </div>
          {messages.map((message, index) => (
            <div className={`customer-chat-message ${message.role}`} key={`${index}-${message.role}`}>
              {message.role === 'assistant' && <span className="customer-chat-avatar" aria-hidden="true">C</span>}
              <p>{message.content}</p>
            </div>
          ))}
          {busy && <div className="customer-chat-message assistant" role="status"><span className="customer-chat-avatar" aria-hidden="true">C</span><p className="customer-chat-thinking"><i /><i /><i /><span className="sr-only">CurrencyAI is thinking</span></p></div>}
          {caseId && <p className="customer-care-success" role="status">Support case received · <code>{caseId}</code></p>}
          <div ref={conversationEnd} />
        </div>

        {!messages.length && (
          <div className="customer-chat-suggestions" aria-label="Suggested questions">
            {suggestions.map((question) => <button type="button" className="customer-chat-suggestion" key={question} onClick={() => void ask(question)} disabled={busy}>{question}</button>)}
          </div>
        )}

        <form className="customer-chat-composer" onSubmit={(event) => { event.preventDefault(); void ask(draft); }} aria-busy={busy}>
          <label className="sr-only" htmlFor="customer-chat-input">Ask CurrencyAI customer care</label>
          <textarea id="customer-chat-input" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={1200} rows={2} placeholder="Type your question…" disabled={busy} />
          <BrowserVoiceInput language={preferences.language} label="Speak your question" onTranscript={(transcript) => { setDraft(transcript); return 'Voice input added to your question. Review it, then select Send.'; }} />
          <button className="button primary" type="submit" disabled={busy || !draft.trim()}> {busy ? 'Thinking…' : 'Send'} </button>
        </form>
        <p className="customer-chat-privacy">Don’t include passwords, one-time codes, API keys, or payment details. Chat messages are used to answer this request and aren’t written to server logs.</p>
        {error && <p className="error-state" role="alert">{error}</p>}

        {ticket && !caseId && (
          <section className="customer-chat-escalation" aria-labelledby="escalation-heading">
            <p className="eyebrow">THE ASSISTANT COULDN’T RESOLVE THIS</p>
            <h3 id="escalation-heading" ref={escalationHeading} tabIndex={-1}>Scroll down to create a customer-care ticket</h3>
            <p className="customer-chat-summary">{ticket.summary}</p>
            <form className="customer-chat-ticket-form" onSubmit={(event) => void createTicket(event)} aria-busy={ticketBusy}>
              {!user && <>
                <label className="field"><span>Your name</span><input autoComplete="name" minLength={2} maxLength={80} required value={contactName} onChange={(event) => setContactName(event.target.value)} /></label>
                <label className="field"><span>Reply email</span><input type="email" autoComplete="email" maxLength={254} required value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} /></label>
              </>}
              {user && <p>We’ll reply to <strong>{user.email}</strong>.</p>}
              <button className="button primary" type="submit" disabled={ticketBusy}>{ticketBusy ? 'Creating case…' : 'Create support case'}</button>
              <button className="button ghost" type="button" disabled={ticketBusy} onClick={() => setTicket(null)}>Keep chatting</button>
            </form>
            {ticketError && <p className="error-state" role="alert">{ticketError}</p>}
            <small>The AI-generated summary above is what will be emailed to customer care. You can review it before sending.</small>
          </section>
        )}
      </section>
    </div>
  );
}
