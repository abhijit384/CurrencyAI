import { voiceRouter as router } from "@/accessibility/voiceNavigation";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { DepthButton, Screen } from "@/components/ui";
import { AccessibilityPreferences } from "@/accessibility/AccessibilityPreferences";
import { useScreenVoice } from "@/accessibility/VoiceGuidanceProvider";
import { voiceStrings } from "@/accessibility/voiceStrings";
import { useSettings } from "@/contexts/SettingsContext";
import { colors, spacing } from "@/theme";

export default function AccessibilitySetup() {
  const { t } = useSettings();
  const voice = useScreenVoice(
    "accessibility-setup",
    voiceStrings.accessibility,
  );
  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>PERSONALIZE CURRENCYAI</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {t("accessibilityPreferences")}
          </Text>
          <Text style={styles.body}>{t("accessibilityIntro")}</Text>
        </View>
        <AccessibilityPreferences voice={voice} />
        <DepthButton onPress={() => router.replace("/(tabs)/home")}>
          {t("continueHome")}
        </DepthButton>
      </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  screen: { gap: spacing.md },
  header: { gap: spacing.sm },
  eyebrow: {
    color: colors.gold,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.7,
  },
  title: { color: colors.text, fontSize: 34, fontWeight: "900" },
  body: { color: colors.textMuted, fontSize: 17, lineHeight: 25 },
  panel: { gap: spacing.sm },
  row: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  label: { flex: 1, color: colors.text, fontSize: 18, fontWeight: "700" },
});
