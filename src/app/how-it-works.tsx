import { ScrollView, StyleSheet } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { GlassPanel, Screen } from '@/components/ui';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import { RepeatInstruction } from '@/accessibility/VoiceControls';
import { colors, spacing } from '@/theme';
export default function HowItWorks() {
  const voice = useScreenVoice('help', voiceStrings.help);
  return (
    <Screen>
      <ScrollView>
        <GlassPanel style={styles.panel}>
          <Text accessibilityRole="header" style={styles.title}>
            How to scan a note
          </Text>
          <Text style={styles.body}>{voiceStrings.help}</Text>
          <Text style={styles.body}>
            Supported notes: 10, 20, 50, 100, 200 and 500 rupees. CurrencyAI does not support 2000
            rupee notes. Visual assessment is not a guarantee of authenticity.
          </Text>
          <RepeatInstruction voice={voice} />
        </GlassPanel>
      </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  panel: { gap: spacing.md },
  title: { color: colors.text, fontSize: 28, fontWeight: '900' },
  body: { color: colors.textMuted, fontSize: 17 },
});
