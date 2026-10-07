import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { DepthButton, Screen } from '@/components/ui';
import { AccessibilityPreferences } from '@/accessibility/AccessibilityPreferences';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import { useSettings } from '@/contexts/SettingsContext';
import { palette } from '@/theme';
export default function Settings() {
  const voice = useScreenVoice('settings', voiceStrings.settings);
  const { settings, update, theme } = useSettings();
  const current = palette(theme);
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <AccessibilityPreferences voice={voice} />
        <Text accessibilityRole="header" style={[styles.heading, { color: current.text }]}>
          Appearance
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {(['system', 'light', 'dark'] as const).map((themeMode) => (
            <DepthButton
              key={themeMode}
              style={{ flexGrow: 1 }}
              accessibilityLabel={`${themeMode === 'system' ? 'System default' : themeMode} appearance`}
              accessibilityState={{ selected: settings.themeMode === themeMode }}
              onPress={() => update({ themeMode })}
            >
              {themeMode === 'system' ? 'System default' : themeMode === 'light' ? 'Light mode' : 'Dark mode'}
            </DepthButton>
          ))}
        </View>
        <Text accessibilityRole="header" style={[styles.heading, { color: current.text }]}>
          Interface and voice language
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(['en', 'hi', 'bn'] as const).map((language) => (
            <DepthButton
              key={language}
              style={{ flexGrow: 1 }}
              accessibilityLabel={
                language === 'en' ? 'English' : language === 'hi' ? 'Hindi' : 'Bengali'
              }
              accessibilityState={{ selected: settings.language === language }}
              onPress={() => update({ language })}
            >
              {language === 'en' ? 'English' : language === 'hi' ? 'Hindi' : 'Bengali'}
            </DepthButton>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '800', marginVertical: 12 },
});
