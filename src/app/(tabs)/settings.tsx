import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { DepthButton, Screen } from '@/components/ui';
import { AccessibilityPreferences } from '@/accessibility/AccessibilityPreferences';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import { useSettings } from '@/contexts/SettingsContext';
import { colors } from '@/theme';
export default function Settings() {
  const voice = useScreenVoice('settings', voiceStrings.settings);
  const { settings, update } = useSettings();
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <AccessibilityPreferences voice={voice} />
        <Text accessibilityRole="header" style={styles.heading}>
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
  heading: { color: colors.text, fontSize: 20, fontWeight: '800', marginVertical: 12 },
});
