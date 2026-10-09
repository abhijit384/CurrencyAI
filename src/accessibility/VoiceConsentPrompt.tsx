import { useEffect, useRef } from 'react';
import { AccessibilityInfo, findNodeHandle, Modal, Pressable, StyleSheet, Text as NativeText, View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { useAuth } from '@/contexts/AuthContext';
import { useSettings } from '@/contexts/SettingsContext';
import { palette, spacing } from '@/theme';
import { shouldAskVoiceConsent } from './voiceConsent';

export function VoiceConsentPrompt({ route }: { route: string }) {
  const { user, loading } = useAuth();
  const { theme, settings, hydrated, update } = useSettings();
  const current = palette(theme);
  const heading = useRef<NativeText>(null);
  const visible = shouldAskVoiceConsent({
    hydrated,
    authenticated: Boolean(user) && !loading,
    voiceConsent: settings.voiceConsent,
    route,
  });

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      const node = findNodeHandle(heading.current);
      if (node !== null) AccessibilityInfo.setAccessibilityFocus(node);
    }, 350);
    return () => clearTimeout(timer);
  }, [visible]);

  const choose = (enabled: boolean) => update({
    voiceGuidance: enabled,
    voiceConsent: enabled ? 'enabled' : 'disabled',
  });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => choose(false)}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: current.surface, borderColor: current.border }]}>
          <Text ref={heading} accessibilityRole="header" style={[styles.title, { color: current.text }]}>Would you like spoken guidance?</Text>
          <Text style={[styles.body, { color: current.textMuted }]}>CurrencyAI can read page guidance, scan results and customer-care replies aloud. You can change this any time in Settings. All touch controls remain available. Enabling hands-free commands will request microphone permission.</Text>
          <Pressable accessibilityRole="button" onPress={() => choose(true)} style={[styles.primary, { backgroundColor: current.emerald }]}>
            <Text style={[styles.primaryText, { color: current.background }]}>Turn on spoken guidance</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => choose(false)} style={[styles.secondary, { borderColor: current.border }]}>
            <Text style={[styles.secondaryText, { color: current.text }]}>Keep voice guidance off</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: spacing.lg, backgroundColor: 'rgba(0,0,0,0.68)' },
  dialog: { gap: spacing.md, borderWidth: 1, borderRadius: 26, padding: spacing.lg },
  title: { fontSize: 24, lineHeight: 31, fontWeight: '900' },
  body: { fontSize: 16, lineHeight: 24 },
  primary: { minHeight: 54, justifyContent: 'center', alignItems: 'center', borderRadius: 16, padding: spacing.md },
  primaryText: { fontSize: 16, fontWeight: '900' },
  secondary: { minHeight: 52, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderRadius: 16, padding: spacing.md },
  secondaryText: { fontSize: 16, fontWeight: '800' },
});
