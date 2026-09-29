import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { CurrencyOrb, DepthButton, GlassPanel, Screen } from '@/components/ui';
import { useSettings } from '@/contexts/SettingsContext';
import { colors, spacing } from '@/theme';
export default function Welcome() { const { t, settings } = useSettings(); return <Screen style={styles.screen}><View style={styles.hero}><CurrencyOrb reducedMotion={settings.reducedMotion} /><Text accessibilityRole="header" style={styles.title}>{t('appName')}</Text><Text style={styles.tagline}>{t('tagline')}</Text></View><GlassPanel style={styles.actions}><DepthButton onPress={() => router.push('/auth/login')}>{t('signIn')}</DepthButton><DepthButton onPress={() => router.push('/auth/signup')}>{t('signUp')}</DepthButton><Text style={styles.note}>Email and password only. No phone number or OTP required.</Text></GlassPanel></Screen>; }
const styles = StyleSheet.create({ screen: { justifyContent: 'space-between' }, hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }, title: { color: colors.text, fontSize: 44, fontWeight: '900' }, tagline: { color: colors.textMuted, fontSize: 19, textAlign: 'center' }, actions: { gap: spacing.md }, note: { color: colors.textMuted, textAlign: 'center' } });
