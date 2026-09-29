import { StyleSheet, Text } from 'react-native';
import { DepthButton, GlassPanel, Screen } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { colors, spacing } from '@/theme';
export default function Profile() { const { user, logout } = useAuth(); return <Screen><GlassPanel style={styles.panel}><Text style={styles.name}>{user?.name ?? 'CurrencyAI user'}</Text><Text style={styles.email}>{user?.email ?? ''}</Text><Text style={styles.note}>Authentication uses email and password only. Your password is never stored on this device.</Text><DepthButton onPress={logout}>Sign out</DepthButton></GlassPanel></Screen>; }
const styles = StyleSheet.create({ panel: { gap: spacing.md }, name: { color: colors.text, fontSize: 30, fontWeight: '900' }, email: { color: colors.emerald, fontSize: 18 }, note: { color: colors.textMuted, lineHeight: 23 } });
