import { useEffect, useRef, useState, useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { apiRequest } from '@/api/client';
import { RepeatInstruction } from '@/accessibility/VoiceControls';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import { DepthButton, GlassPanel, Screen } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useSettings } from '@/contexts/SettingsContext';
import { VoiceInputButton } from '@/components/VoiceInputButton';
import { palette, spacing } from '@/theme';
import { registerVoiceActionHandler } from '@/accessibility/voiceCommandActions';
import type { VoiceAction } from '@/accessibility/voiceCommands';

type ChatMessage = { role: 'user' | 'assistant'; content: string };
type Category = 'account' | 'scan' | 'accessibility' | 'privacy' | 'technical' | 'other';
type SupportAnswer = { answer: string; resolved: boolean; category: Category; ticketSummary: string };
type TicketDraft = { category: Category; summary: string };

const suggestions = [
  'Which Indian notes can CurrencyAI identify?',
  'Why does a scan say Unable to Verify?',
  'How do I recover my account?',
  'How do I delete my account?',
  'How do I turn on voice guidance?',
];

export default function CustomerCare() {
  const { user } = useAuth();
  const { theme, settings } = useSettings();
  const current = palette(theme);
  const voice = useScreenVoice('customer-care', voiceStrings.customerCare);
  const chatScroll = useRef<ScrollView>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [ticketBusy, setTicketBusy] = useState(false);
  const [error, setError] = useState('');
  const [ticketError, setTicketError] = useState('');
  const [ticket, setTicket] = useState<TicketDraft | null>(null);
  const [caseId, setCaseId] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const canCreateTicket = Boolean(user) || (contactName.trim().length >= 2 && contactEmail.includes('@'));

  useEffect(() => {
    if (messages.length === 0) return;
    const frame = requestAnimationFrame(() => chatScroll.current?.scrollToEnd({ animated: true }));
    return () => cancelAnimationFrame(frame);
  }, [messages.length]);

  const ask = async (value: string) => {
    const content = value.trim();
    if (!content || content.length > 1200 || busy) return;
    const next: ChatMessage[] = [...messages, { role: 'user' as const, content }].slice(-10);
    setMessages(next);
    setQuestion('');
    setBusy(true);
    setError('');
    setTicket(null);
    setTicketError('');
    setCaseId('');
    try {
      const result = await apiRequest<SupportAnswer>(
        '/support/assistant/chat',
          { method: 'POST', body: JSON.stringify({ messages: next, language: settings.language }) },
        45_000,
      );
      const assistantContent = result.resolved
        ? result.answer
        : `${result.answer} Scroll down to create a customer care ticket if this does not solve your problem.`;
      setMessages((currentMessages) => [
        ...currentMessages,
        { role: 'assistant' as const, content: assistantContent },
      ].slice(-20));
      if (result.resolved) {
        voice.speak('CUSTOMER_CARE_ANSWER', assistantContent, 'INFORMATION', 'STATUS');
      } else {
        setTicket({ category: result.category, summary: result.ticketSummary });
        voice.speak('CUSTOMER_CARE_ESCALATION', assistantContent, 'INFORMATION', 'STATUS');
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The help assistant is unavailable. Please try again.';
      setError(message);
      setMessages((currentMessages) => [
        ...currentMessages,
        { role: 'assistant' as const, content: 'I could not reach the help assistant. Your message has not been sent to customer care. Please try again shortly.' },
      ].slice(-20));
      voice.error(message);
    } finally {
      setBusy(false);
    }
  };

  const createTicket = async () => {
    if (!ticket || ticketBusy) return;
    setTicketBusy(true);
    setTicketError('');
    try {
      const result = await apiRequest<{ caseId: string; received: boolean; customerConfirmationSent?: boolean }>('/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          name: user?.name ?? contactName,
          email: user?.email ?? contactEmail,
          category: ticket.category,
          message: ticket.summary,
        }),
      });
      setCaseId(result.caseId);
      setTicket(null);
      const confirmation = result.customerConfirmationSent === true
        ? ' A receipt was sent to your email.'
        : result.customerConfirmationSent === false
          ? ' A confirmation email could not be sent, but customer care received your case.'
          : '';
      const receivedMessage = settings.language === 'hi'
        ? `आपका सहायता अनुरोध प्राप्त हुआ। केस आईडी ${result.caseId} है। आगे के लिए इसे रखें।${result.customerConfirmationSent === true ? ' रसीद आपके ईमेल पर भेजी गई है।' : result.customerConfirmationSent === false ? ' सहायता टीम को अनुरोध मिल गया है, लेकिन पुष्टि ईमेल नहीं भेजा जा सका।' : ''}`
        : settings.language === 'bn'
          ? `আপনার সহায়তার অনুরোধ পাওয়া গেছে। কেস আইডি ${result.caseId}। পরে যোগাযোগের জন্য এটি রাখুন।${result.customerConfirmationSent === true ? ' রসিদ আপনার ইমেলে পাঠানো হয়েছে।' : result.customerConfirmationSent === false ? ' সহায়তা দল অনুরোধ পেয়েছে, তবে নিশ্চিতকরণ ইমেল পাঠানো যায়নি।' : ''}`
          : `Your AI-prepared support case was received. Case ID: ${result.caseId}. Keep it for follow-up.${confirmation}`;
      setMessages((currentMessages) => [
        ...currentMessages,
        { role: 'assistant' as const, content: receivedMessage },
      ].slice(-20));
      voice.speak('TICKET_SENT', receivedMessage, 'INFORMATION', 'STATUS');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Your support case could not be created. Try again shortly.';
      setTicketError(message);
      voice.error(message);
    } finally {
      setTicketBusy(false);
    }
  };

  useFocusEffect(
    useCallback(
      () => registerVoiceActionHandler((action: VoiceAction) => {
        if (action === 'send-question') {
          if (!question.trim()) return 'Say your question first, then say send question.';
          void ask(question);
          return 'Sending your question to CurrencyAI customer care.';
        }
        if (action === 'create-support-ticket') {
          if (!ticket) return 'CurrencyAI has not prepared a support ticket yet. Ask the assistant for help first.';
          if (!canCreateTicket) return 'Add your name and reply email before creating a support ticket.';
          void createTicket();
          return 'Creating the support ticket.';
        }
        return null;
      }),
      [question, ticket, canCreateTicket],
    ),
  );

  const fieldStyle = [
    styles.input,
    { color: current.text, borderColor: current.border, backgroundColor: theme === 'light' ? '#F3F7F3' : 'rgba(3,12,8,0.55)' },
    settings.largeText && styles.largeInput,
  ];

  return (
    <Screen>
      <ScrollView ref={chatScroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.heading}>
          <Text style={[styles.eyebrow, { color: current.gold }]}>CURRENCYAI / CUSTOMER CARE</Text>
          <Text accessibilityRole="header" style={[styles.title, { color: current.text }]}>Ask CurrencyAI.</Text>
          <Text style={[styles.body, { color: current.textMuted }]}>Chat with the CurrencyAI assistants. If they can’t resolve your issue, they’ll prepare a support case. CurrencyAI will tell you to scroll down to review and create it.</Text>
        </View>

        <GlassPanel style={styles.chatPanel}>
          <View style={styles.chatHeader}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: current.text }]}>How can I help?</Text>
            <Text style={[styles.status, { color: current.emerald }]}>●  CurrencyAI assistant</Text>
          </View>
          <View accessibilityRole="list" style={styles.messages}>
            <View style={styles.assistantRow}>
              <View style={[styles.avatar, { backgroundColor: current.emerald }]}><Text style={styles.avatarText}>C</Text></View>
              <Text selectable textBreakStrategy="highQuality" android_hyphenationFrequency="full" style={[styles.bubble, styles.assistantBubble, { color: current.text, borderColor: current.border, backgroundColor: theme === 'light' ? '#F3F7F3' : 'rgba(3,12,8,0.55)' }]}>Hello{user?.name ? ` ${user.name.trim().split(/\s+/)[0]}` : ''}. I can help with CurrencyAI accounts, scans, accessibility and privacy. Don’t send passwords or verification codes.</Text>
            </View>
            {messages.map((message, index) => (
              <View key={`${index}-${message.role}`} style={message.role === 'user' ? styles.userRow : styles.assistantRow} accessibilityRole="text">
                {message.role === 'assistant' && <View style={[styles.avatar, { backgroundColor: current.emerald }]}><Text style={styles.avatarText}>C</Text></View>}
                <Text selectable textBreakStrategy="highQuality" android_hyphenationFrequency="full" style={[styles.bubble, message.role === 'user' ? styles.userBubble : styles.assistantBubble, { color: current.text, borderColor: current.border, backgroundColor: message.role === 'user' ? (theme === 'light' ? '#E4F6EE' : 'rgba(48,217,139,0.12)') : (theme === 'light' ? '#F3F7F3' : 'rgba(3,12,8,0.55)') }]}>{message.content}</Text>
              </View>
            ))}
            {busy && <Text accessibilityLiveRegion="polite" style={[styles.body, { color: current.textMuted }]}>CurrencyAI is thinking…</Text>}
            {!!caseId && <View accessibilityLiveRegion="polite" style={[styles.success, { borderColor: current.border }]}><Text style={[styles.successTitle, { color: current.emerald }]}>Case received</Text><Text selectable style={[styles.body, { color: current.text }]}>{caseId}</Text></View>}
          </View>
          {!messages.length && <View style={styles.suggestions}>
            {suggestions.map((item) => <DepthButton key={item} disabled={busy} onPress={() => void ask(item)}>{item}</DepthButton>)}
          </View>}
          <TextInput
            accessibilityLabel="Ask CurrencyAI customer care"
            accessibilityHint="Do not include passwords or verification codes."
            multiline
            maxLength={1200}
            value={question}
            onChangeText={setQuestion}
            placeholder="Type your question…"
            placeholderTextColor={current.textMuted}
            editable={!busy}
            style={[fieldStyle, styles.composerInput]}
          />
          <VoiceInputButton label="Speak your question" onTranscript={(transcript) => { setQuestion(transcript); return 'Voice input added to your question. Review it, then select Send question.'; }} />
          <DepthButton disabled={busy || !question.trim()} accessibilityState={{ disabled: busy || !question.trim(), busy }} onPress={() => void ask(question)}>{busy ? 'Thinking…' : 'Send question'}</DepthButton>
          <Text style={[styles.disclaimer, { color: current.textMuted }]}>Never include passwords, one-time codes, API keys, or payment details. Chat messages are used to answer and aren’t written to server logs.</Text>
          {!!error && <Text accessibilityRole="alert" style={[styles.feedback, { color: current.danger }]}>{error}</Text>}
        </GlassPanel>

        {ticket && !caseId && <GlassPanel style={[styles.section, styles.escalation]}>
          <Text style={[styles.eyebrow, { color: current.gold }]}>THE ASSISTANT COULDN’T RESOLVE THIS</Text>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: current.text }]}>Scroll down to create a customer care ticket</Text>
          <Text style={[styles.body, styles.summary, { color: current.text }]}>{ticket.summary}</Text>
          {!user && <>
            <TextInput accessibilityLabel="Your name" autoComplete="name" value={contactName} onChangeText={setContactName} maxLength={80} placeholder="Your name" placeholderTextColor={current.textMuted} style={fieldStyle} />
            <TextInput accessibilityLabel="Reply email" autoComplete="email" keyboardType="email-address" autoCapitalize="none" value={contactEmail} onChangeText={setContactEmail} maxLength={254} placeholder="Reply email" placeholderTextColor={current.textMuted} style={fieldStyle} />
          </>}
          {user && <Text style={[styles.body, { color: current.textMuted }]}>We’ll reply to {user.email}.</Text>}
          <DepthButton disabled={ticketBusy || !canCreateTicket} accessibilityState={{ disabled: ticketBusy || !canCreateTicket, busy: ticketBusy }} onPress={() => void createTicket()}>{ticketBusy ? 'Creating case…' : 'Create support case'}</DepthButton>
          <DepthButton disabled={ticketBusy} onPress={() => setTicket(null)}>Keep chatting</DepthButton>
          <Text style={[styles.disclaimer, { color: current.textMuted }]}>Review the assistant’s summary before sending it to customer care.</Text>
          {!!ticketError && <Text accessibilityRole="alert" style={[styles.feedback, { color: current.danger }]}>{ticketError}</Text>}
        </GlassPanel>}
        <RepeatInstruction voice={voice} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md, paddingBottom: spacing.xl },
  heading: { gap: spacing.xs, paddingTop: spacing.md },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.6 },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '900', letterSpacing: -0.7 },
  section: { gap: spacing.md, borderRadius: 25 },
  chatPanel: { gap: spacing.md, borderRadius: 25 },
  chatHeader: { gap: 5, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#69857966' },
  status: { fontSize: 13, fontWeight: '700' },
  messages: { gap: 14 },
  assistantRow: { width: '100%', flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  userRow: { width: '100%', flexDirection: 'row', justifyContent: 'flex-end' },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#072019', fontWeight: '900' },
  bubble: { maxWidth: '90%', minWidth: 0, flexShrink: 1, flexWrap: 'wrap', borderWidth: 1, borderRadius: 17, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, lineHeight: 23, includeFontPadding: false },
  assistantBubble: { flex: 1, maxWidth: undefined, borderBottomLeftRadius: 5 },
  userBubble: { borderBottomRightRadius: 5 },
  body: { fontSize: 15, lineHeight: 23 },
  sectionTitle: { fontSize: 23, lineHeight: 29, fontWeight: '800' },
  suggestions: { gap: 12 },
  input: { minHeight: 52, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  largeInput: { fontSize: 19, lineHeight: 27 },
  composerInput: { minHeight: 78, textAlignVertical: 'top' },
  disclaimer: { fontSize: 12, lineHeight: 18 },
  feedback: { fontSize: 15, lineHeight: 22 },
  success: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 5 },
  successTitle: { fontSize: 18, fontWeight: '800' },
  escalation: { borderColor: '#E38A7B99' },
  summary: { padding: 12, borderLeftWidth: 3, borderLeftColor: '#30D98B', backgroundColor: 'rgba(48,217,139,0.08)' },
});
