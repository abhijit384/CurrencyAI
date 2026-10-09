import { StyleSheet, Switch, View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { DepthButton, GlassPanel } from '@/components/ui';
import { useSettings, type AppSettings } from '@/contexts/SettingsContext';
import { useScreenVoice } from './VoiceGuidanceProvider';
import { RepeatInstruction } from './VoiceControls';
import { palette, spacing } from '@/theme';

const toggles: [keyof AppSettings, string, string][] = [
  [
    'voiceGuidance',
    'Voice guidance',
    'Spoken screen context, capture guidance and status. TalkBack controls remain accessible when this is off.',
  ],
  ['haptics', 'Haptics', 'Vibration feedback for capture, success, warnings and errors.'],
  [
    'largeText',
    'Larger action text',
    'Enlarges action labels. All text also follows the phone font-size setting.',
  ],
  [
    'reducedMotion',
    'Reduced motion',
    'Stops decorative motion. The phone reduced-motion setting is also respected.',
  ],
  [
    'autoCapture',
    'Hands-free countdown by default',
    'Start capture uses a five second countdown. You can cancel it or capture immediately. This does not certify note position.',
  ],
  [
    'autoReadResults',
    'Read results automatically',
    'Reads denomination and final visual assessment. Repeat result remains available.',
  ],
];
export function AccessibilityPreferences({ voice }: { voice: ReturnType<typeof useScreenVoice> }) {
  const { settings, update, theme } = useSettings();
  const current = palette(theme);
  return (
    <View style={styles.content}>
      <GlassPanel>
        {toggles.map(([key, label, hint]) => (
          <View key={key} style={styles.row}>
            <Text style={[styles.label, { color: current.text }]} accessible={false}>
              {label}
            </Text>
            <Switch
              hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
              accessibilityRole="switch"
              accessibilityLabel={label}
              accessibilityHint={hint}
              accessibilityState={{ checked: Boolean(settings[key]) }}
              value={Boolean(settings[key])}
              onValueChange={(value) => update({ [key]: value })}
            />
          </View>
        ))}
      </GlassPanel>
      <GlassPanel>
        <Text accessibilityRole="header" style={[styles.heading, { color: current.text }]}>
          Speech speed
        </Text>
        {(
          [
            ['Slow', 0.7],
            ['Normal', 0.9],
            ['Fast', 1.2],
          ] as const
        ).map(([label, rate]) => (
          <DepthButton
            key={label}
            accessibilityLabel={`${label} speech speed`}
            accessibilityState={{ selected: settings.speechRate === rate }}
            onPress={() => {
              update({ speechRate: rate });
              voice.previewRate(rate);
            }}
          >
            {label}
          </DepthButton>
        ))}
      </GlassPanel>
      <RepeatInstruction voice={voice} />
    </View>
  );
}
const styles = StyleSheet.create({
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { fontSize: 18, flex: 1 },
  heading: { fontSize: 22, fontWeight: '800', marginBottom: spacing.md },
});
