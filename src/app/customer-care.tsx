import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiRequest } from '@/api/client';
import { RepeatInstruction } from '@/accessibility/VoiceControls';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import { DepthButton, GlassPanel, Screen } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useSettings } from '@/contexts/SettingsContext';
import { palette, spacing } from '@/theme';

const faqs = [
  { question: 'Which Indian notes can CurrencyAI identify?', answer: 'CurrencyAI supports ₹10, ₹20, ₹50, ₹100, ₹200 and ₹500 notes. ₹2000 is unsupported. A visual result is not a guarantee of authenticity.' },
  { question: 'Why does a scan say Unable to Verify?', answer: 'The image may be unclear, the visible evidence may disagree, or the analysis service may be unavailable. Retake the photo in even light and keep the full note in frame. Uncertainty is not a REAL or FAKE verdict.' },
  { question: 'How can I improve a scan?', answer: 'Place one note on a plain contrasting surface. Keep all edges in frame, hold the phone steady and use bright indirect light. Avoid glare, shadows, fingers over printed details and multiple notes.' },
  { question: 'Can CurrencyAI guarantee a note is genuine?', answer: 'No. CurrencyAI provides automated visual assistance. It cannot inspect tactile, ultraviolet, infrared, machine-readable or other details that are not visible in your photo.' },
  { question: 'How do I save or delete scan history?', answer: 'Save an eligible result from its result screen. Open History to delete one saved scan or clear your saved history.' },
  { question: 'Why do I need to complete my profile?', answer: 'Existing accounts missing a valid date of birth or Indian mobile number are asked for only the missing details. Email verification confirms the update. No phone code is sent.' },
  { question: 'How do I recover my account?', answer: 'Choose Forgot password on the login screen and follow the email verification steps. If you cannot access your account email, send customer care a ticket with a reply address.' },
  { question: 'How do I turn on voice guidance?', answer: 'Voice guidance is available in Settings. You can also use TalkBack and the repeat-instructions control on each screen.' },
];
const categories = [
  ['account', 'Account'], ['scan', 'Scan'], ['accessibility', 'Accessibility'],
  ['privacy', 'Privacy'], ['technical', 'Technical'], ['other', 'Other'],
] as const;
type Category = (typeof categories)[number][0];

export default function CustomerCare() {
  const { user } = useAuth();
  const { theme, settings } = useSettings();
  const current = palette(theme);
  const voice = useScreenVoice('customer-care', voiceStrings.customerCare);
  const [query, setQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const formName = name ?? user?.name ?? '';
  const formEmail = email ?? user?.email ?? '';
  const [category, setCategory] = useState<Category>('technical');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [caseId, setCaseId] = useState('');
  const visibleFaqs = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return terms.length ? faqs.filter((faq) => terms.every((term) => `${faq.question} ${faq.answer}`.toLowerCase().includes(term))) : faqs;
  }, [query]);

  const sendTicket = async () => {
    setBusy(true);
    setError('');
    setCaseId('');
    try {
      const result = await apiRequest<{ caseId: string; received: boolean }>('/support/tickets', {
        method: 'POST',
        body: JSON.stringify({ name: formName, email: formEmail, category, message }),
      });
      setCaseId(result.caseId);
      setMessage('');
      voice.speak('TICKET_SENT', `Your support ticket was received. Your case ID is ${result.caseId}.`, 'INFORMATION', 'STATUS');
    } catch (cause) {
      const text = cause instanceof Error ? cause.message : 'Your ticket could not be sent. Try again shortly.';
      setError(text);
      voice.error(text);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.heading}>
          <Text style={[styles.eyebrow, { color: current.gold }]}>CURRENCYAI / CUSTOMER CARE</Text>
          <Text accessibilityRole="header" style={[styles.title, { color: current.text }]}>How can we help?</Text>
          <Text style={[styles.body, { color: current.textMuted }]}>Search CurrencyAI answers first. If they don’t solve it, send a support ticket and keep its case ID.</Text>
        </View>

        <GlassPanel style={styles.section}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: current.text }]}>Quick answers</Text>
          <TextInput
            accessibilityLabel="Search help topics"
            placeholder="Search a question"
            placeholderTextColor={current.textMuted}
            value={query}
            onChangeText={setQuery}
            style={[styles.input, { color: current.text, borderColor: current.border, backgroundColor: theme === 'light' ? '#F3F7F3' : 'rgba(3,12,8,0.55)' }, settings.largeText && styles.largeInput]}
            returnKeyType="search"
          />
          {visibleFaqs.length ? visibleFaqs.map((faq) => {
            const expanded = openFaq === faq.question;
            return (
              <Pressable
                key={faq.question}
                accessibilityRole="button"
                accessibilityLabel={`${faq.question}${expanded ? '. Hide answer.' : '. Show answer.'}`}
                accessibilityState={{ expanded }}
                onPress={() => {
                  setOpenFaq(expanded ? null : faq.question);
                  if (!expanded) voice.speak(`FAQ_${faq.question}`, `${faq.question}. ${faq.answer}`, 'INFORMATION', 'GUIDANCE');
                }}
                style={[styles.faq, { borderColor: current.border }]}
              >
                <View style={styles.faqHeading}>
                  <Text style={[styles.faqQuestion, { color: current.text }, settings.largeText && styles.largeText]}>{faq.question}</Text>
                  <Text accessibilityElementsHidden style={{ color: current.emerald, fontSize: 22 }}>{expanded ? '−' : '+'}</Text>
                </View>
                {expanded ? <Text style={[styles.faqAnswer, { color: current.textMuted }, settings.largeText && styles.largeText]}>{faq.answer}</Text> : null}
              </Pressable>
            );
          }) : <Text style={[styles.body, { color: current.textMuted }]}>No matching answer. Send a ticket and we’ll help directly.</Text>}
        </GlassPanel>

        <GlassPanel style={styles.section}>
          <Text style={[styles.eyebrow, { color: current.gold }]}>STILL NEED HELP?</Text>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: current.text }]}>Create a support case</Text>
          <Text style={[styles.body, { color: current.textMuted }]}>A unique case ID will be assigned when the ticket is received.</Text>
          <TextInput accessibilityLabel="Your name" autoComplete="name" value={formName} onChangeText={setName} maxLength={80} placeholder="Your name" placeholderTextColor={current.textMuted} style={[styles.input, { color: current.text, borderColor: current.border, backgroundColor: theme === 'light' ? '#F3F7F3' : 'rgba(3,12,8,0.55)' }, settings.largeText && styles.largeInput]} />
          <TextInput accessibilityLabel="Reply email" autoComplete="email" keyboardType="email-address" autoCapitalize="none" value={formEmail} onChangeText={setEmail} maxLength={254} placeholder="Reply email" placeholderTextColor={current.textMuted} style={[styles.input, { color: current.text, borderColor: current.border, backgroundColor: theme === 'light' ? '#F3F7F3' : 'rgba(3,12,8,0.55)' }, settings.largeText && styles.largeInput]} />
          <Text style={[styles.label, { color: current.text }]}>Choose a topic</Text>
          <View style={styles.categories}>
            {categories.map(([value, label]) => (
              <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: category === value }} onPress={() => setCategory(value)} style={[styles.category, { borderColor: category === value ? current.emerald : current.border, backgroundColor: category === value ? (theme === 'light' ? 'rgba(8,123,82,0.12)' : 'rgba(48,217,139,0.12)') : 'transparent' }]}>
                <Text style={[styles.categoryText, { color: current.text }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            accessibilityLabel="Describe how customer care can help"
            accessibilityHint="At least 15 characters. Do not include passwords or email verification codes."
            multiline
            textAlignVertical="top"
            maxLength={4000}
            value={message}
            onChangeText={setMessage}
            placeholder="Describe the issue. Don’t include passwords or verification codes."
            placeholderTextColor={current.textMuted}
            style={[styles.input, styles.message, { color: current.text, borderColor: current.border, backgroundColor: theme === 'light' ? '#F3F7F3' : 'rgba(3,12,8,0.55)' }, settings.largeText && styles.largeInput]}
          />
          {!!error && <Text accessibilityRole="alert" style={[styles.feedback, { color: current.danger }]}>{error}</Text>}
          {!!caseId && <View accessibilityLiveRegion="polite" style={[styles.success, { borderColor: current.border }]}><Text style={[styles.successTitle, { color: current.emerald }]}>Ticket received</Text><Text selectable style={[styles.body, { color: current.text }]}>Your case ID: {caseId}</Text><Text style={[styles.body, { color: current.textMuted }]}>Keep this ID for follow-up.</Text></View>}
          <DepthButton disabled={busy || formName.trim().length < 2 || !formEmail.includes('@') || message.trim().length < 15} accessibilityState={{ disabled: busy || formName.trim().length < 2 || !formEmail.includes('@') || message.trim().length < 15, busy }} onPress={() => void sendTicket()}>{busy ? 'Sending ticket…' : 'Send support ticket'}</DepthButton>
          <Text style={[styles.disclaimer, { color: current.textMuted }]}>Never include your password, verification code or payment details.</Text>
        </GlassPanel>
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
  sectionTitle: { fontSize: 23, lineHeight: 29, fontWeight: '800' },
  body: { fontSize: 15, lineHeight: 23 },
  input: { minHeight: 52, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  largeInput: { fontSize: 19, lineHeight: 27 },
  faq: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 13, gap: 9 },
  faqHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  faqQuestion: { flex: 1, fontSize: 16, lineHeight: 23, fontWeight: '700' },
  faqAnswer: { fontSize: 15, lineHeight: 23 },
  largeText: { fontSize: 19, lineHeight: 28 },
  label: { fontSize: 14, fontWeight: '700' },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  category: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 9 },
  categoryText: { fontSize: 13, fontWeight: '700' },
  message: { minHeight: 120, paddingTop: 14 },
  feedback: { fontSize: 15, lineHeight: 22 },
  success: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 5 },
  successTitle: { fontSize: 18, fontWeight: '800' },
  disclaimer: { fontSize: 12, lineHeight: 18 },
});
