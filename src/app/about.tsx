import { StyleSheet } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { GlassPanel, Screen } from '@/components/ui';
import { VISUAL_ASSISTANCE_DISCLAIMER } from '@/constants/recognition';
import { colors, spacing } from '@/theme';
export default function About() { return <Screen><GlassPanel style={styles.panel}><Text style={styles.title}>CurrencyAI v2</Text><Text style={styles.body}>AI-Powered Indian Currency Recognition & Assistance</Text><Text style={styles.body}>Supported notes: ₹10, ₹20, ₹50, ₹100, ₹200 and ₹500. ₹2000 is explicitly unsupported.</Text><Text style={styles.disclaimer}>{VISUAL_ASSISTANCE_DISCLAIMER}</Text></GlassPanel></Screen>; }
const styles = StyleSheet.create({ panel: { gap: spacing.md }, title: { color: colors.text, fontSize: 32, fontWeight: '900' }, body: { color: colors.textMuted, fontSize: 17, lineHeight: 25 }, disclaimer: { color: colors.warning, fontSize: 15, lineHeight: 23 } });
