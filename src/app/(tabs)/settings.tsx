import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { useRouter } from 'expo-router';
import { GlassPanel, Screen } from '@/components/ui';
import { AccessibilityPreferences } from '@/accessibility/AccessibilityPreferences';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import { useSettings } from '@/contexts/SettingsContext';
import { palette } from '@/theme';
export default function Settings() {
  const voice = useScreenVoice('settings', voiceStrings.settings);
  const router = useRouter();
  const { settings, update, theme } = useSettings();
  const current = palette(theme);
  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <AccessibilityPreferences voice={voice} />
        <GlassPanel style={styles.settingsCard}>
          <View style={styles.sectionHeading}>
            <Text accessibilityRole="header" style={[styles.heading, { color: current.text }]}>
              Help & Support
            </Text>
            <Text style={[styles.description, { color: current.textMuted }]}>
              Start with CurrencyAI. If it cannot resolve your question, review an AI-prepared support case.
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open Help and Support"
            onPress={() => router.push('/customer-care' as never)}
            style={({ pressed }) => [
              styles.supportButton,
              {
                borderColor: current.border,
                backgroundColor: theme === 'light' ? 'rgba(22,153,101,0.11)' : 'rgba(48,217,139,0.1)',
                opacity: pressed ? 0.82 : 1,
              },
            ]}
          >
            <View style={[styles.supportIcon, { borderColor: current.border }]}>
              <Text style={[styles.supportIconText, { color: current.emerald }]}>?</Text>
            </View>
            <View style={styles.supportCopy}>
              <Text style={[styles.supportTitle, { color: current.text }]}>Open Customer Care</Text>
              <Text style={[styles.choiceDescription, { color: current.textMuted }]}>AI chat and support cases</Text>
            </View>
            <Text accessibilityElementsHidden style={[styles.supportArrow, { color: current.emerald }]}>›</Text>
          </Pressable>
        </GlassPanel>
        <GlassPanel style={styles.settingsCard}>
          <View style={styles.sectionHeading}>
            <Text accessibilityRole="header" style={[styles.heading, { color: current.text }]}>
              Appearance
            </Text>
            <Text style={[styles.description, { color: current.textMuted }]}>
              Choose how CurrencyAI looks on this device.
            </Text>
          </View>
          <View style={styles.choiceGroup}>
            {(['system', 'light', 'dark'] as const).map((themeMode) => (
              <Pressable
                key={themeMode}
                style={[
                  styles.choice,
                  {
                    borderColor: current.border,
                    backgroundColor:
                      settings.themeMode === themeMode
                        ? theme === 'light'
                          ? 'rgba(8,123,82,0.12)'
                          : 'rgba(48,217,139,0.12)'
                        : 'transparent',
                  },
                ]}
                accessibilityLabel={`${themeMode === 'system' ? 'System default' : themeMode} appearance`}
                accessibilityState={{ selected: settings.themeMode === themeMode }}
                accessibilityRole="radio"
                onPress={() => update({ themeMode })}
              >
                <Text style={[styles.choiceText, { color: current.text }]}>
                  {themeMode === 'system' ? 'System' : themeMode === 'light' ? 'Light' : 'Dark'}
                </Text>
                <Text style={[styles.choiceDescription, { color: current.textMuted }]}>
                  {themeMode === 'system'
                    ? 'Follow device'
                    : themeMode === 'light'
                      ? 'Soft pearl'
                      : 'Deep emerald'}
                </Text>
              </Pressable>
            ))}
          </View>
        </GlassPanel>
        <GlassPanel style={styles.settingsCard}>
          <View style={styles.sectionHeading}>
            <Text accessibilityRole="header" style={[styles.heading, { color: current.text }]}>
              Interface and voice language
            </Text>
            <Text style={[styles.description, { color: current.textMuted }]}>
              Choose the language used for guidance.
            </Text>
          </View>
          <View style={styles.choiceGroup}>
            {(['en', 'hi', 'bn'] as const).map((language) => (
              <Pressable
                key={language}
                style={[
                  styles.choice,
                  {
                    borderColor: current.border,
                    backgroundColor:
                      settings.language === language
                        ? theme === 'light'
                          ? 'rgba(8,123,82,0.12)'
                          : 'rgba(48,217,139,0.12)'
                        : 'transparent',
                  },
                ]}
                accessibilityLabel={
                  language === 'en' ? 'English' : language === 'hi' ? 'Hindi' : 'Bengali'
                }
                accessibilityState={{ selected: settings.language === language }}
                accessibilityRole="radio"
                onPress={() => update({ language })}
              >
                <Text style={[styles.choiceText, { color: current.text }]}>
                  {language === 'en' ? 'English' : language === 'hi' ? 'हिन्दी' : 'বাংলা'}
                </Text>
                <Text style={[styles.choiceDescription, { color: current.textMuted }]}>
                  Voice + interface
                </Text>
              </Pressable>
            ))}
          </View>
        </GlassPanel>
      </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  content: { gap: 14, paddingBottom: 28 },
  settingsCard: { gap: 16, padding: 18, borderRadius: 26 },
  sectionHeading: { gap: 4 },
  heading: { fontSize: 20, fontWeight: '800' },
  description: { fontSize: 14, lineHeight: 20 },
  choiceGroup: { flexDirection: 'row', gap: 8 },
  choice: {
    flex: 1,
    minHeight: 72,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    justifyContent: 'center',
    gap: 3,
  },
  choiceText: { fontSize: 14, fontWeight: '700' },
  choiceDescription: { fontSize: 11 },
  supportButton: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
  },
  supportIcon: { width: 42, height: 42, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  supportIconText: { fontSize: 23, fontWeight: '800' },
  supportCopy: { flex: 1, gap: 3 },
  supportTitle: { fontSize: 15, fontWeight: '800' },
  supportArrow: { fontSize: 30, lineHeight: 34, paddingHorizontal: 5 },
});
