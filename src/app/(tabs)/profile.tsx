import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { DepthButton, GlassPanel, Screen } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import { RepeatInstruction } from '@/accessibility/VoiceControls';
import { voiceRouter as router } from '@/accessibility/voiceNavigation';
import { colors, spacing } from '@/theme';
export default function Profile() {
  const { user, logout } = useAuth();
  const voice = useScreenVoice('profile', voiceStrings.profile);
  const [busy, setBusy] = useState(false);
  return (
    <Screen>
      <ScrollView>
        <GlassPanel style={styles.panel}>
          <Text accessibilityRole="header" style={styles.name}>
            {user?.name ?? 'CurrencyAI user'}
          </Text>
          <Text style={styles.email}>{user?.email ?? ''}</Text>
          <Text style={styles.note}>
            Email verification protects sign-in. Your password is never stored on this device.
          </Text>
          <DepthButton
            accessibilityLabel="Log out of CurrencyAI"
            accessibilityHint="Signs you out and returns to the welcome screen"
            accessibilityState={{ disabled: busy, busy }}
            disabled={busy}
            onPress={async () => {
              setBusy(true);
              voice.stop();
              try {
                await logout();
                router.replace('/auth/welcome');
              } catch {
                setBusy(false);
                voice.error('Unable to log out. Please try again.');
              }
            }}
          >
            Log out
          </DepthButton>
          <RepeatInstruction voice={voice} />
        </GlassPanel>
      </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  panel: { gap: spacing.md },
  name: { color: colors.text, fontSize: 30, fontWeight: '900' },
  email: { color: colors.emerald, fontSize: 18 },
  note: { color: colors.textMuted, fontSize: 17 },
});
