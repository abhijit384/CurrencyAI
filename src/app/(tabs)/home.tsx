import { voiceRouter as router } from '@/accessibility/voiceNavigation';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CurrencyOrb, DepthButton, Screen, VoiceWave } from '@/components/ui';
import { useHomeVoice } from '@/accessibility/useHomeVoice';
import { useAuth } from '@/contexts/AuthContext';
import { greeting } from '@/accessibility/greeting';
import { RepeatInstruction } from '@/accessibility/VoiceControls';
import { useSettings } from '@/contexts/SettingsContext';
import { useScan } from '@/contexts/ScanContext';
import { colors, spacing } from '@/theme';
import { preloadCurrencyModel } from '@/ml/TFLiteCurrencyRecognitionModel';
import { ScanUploadButtons } from '@/components/ScanUploadButtons';
export default function Home() {
  const voice = useHomeVoice();
  const { user } = useAuth();
  const { settings, t } = useSettings();
  const { resetScan } = useScan();
  useEffect(() => {
    preloadCurrencyModel();
  }, []);
  const destinations = [
    [t('history'), '/(tabs)/history', t('recentScans')],
    [t('howItWorks'), '/how-it-works', t('recognitionProcess')],
    [t('settings'), '/(tabs)/settings', t('accessibilityAndVoice')],
    [t('profile'), '/(tabs)/profile', t('accountAndPrivacy')],
  ] as const;
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: spacing.lg }}>
        <View style={styles.header}>
          <Text style={styles.subtitle} accessibilityRole="text">{greeting(user?.name)}</Text>
          <Text style={styles.eyebrow}>{t('productEyebrow')}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {t('appName')}
          </Text>
          <Text style={styles.subtitle}>{t('tagline')}</Text>
        </View>
        <View style={styles.hero}>
          <CurrencyOrb reducedMotion={settings.reducedMotion} />
          <View style={styles.voiceStatus}>
            <VoiceWave enabled={settings.voiceGuidance} />
            <Text style={styles.voiceLabel}>
              {settings.voiceGuidance ? t('voiceReady') : 'Voice guidance off'}
            </Text>
          </View>
        </View>
        <View style={styles.primary}>
          <DepthButton
            accessibilityLabel={t('scanCurrency')}
            accessibilityHint={t('scanAccessibilityHint')}
            onPress={() => {
              voice.leave();
              resetScan();
              router.push('/scan/camera');
            }}
          >
            {t('scanCurrency')}
          </DepthButton>
          <Text style={styles.scanHint}>{t('scanHint')}</Text>
          <ScanUploadButtons />
        </View>
        <View style={styles.links}>
          {destinations.map(([label, href, description]) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${label}. ${description}`}
              key={label}
              onPress={() => router.push(href as never)}
              style={({ pressed }) => [
                styles.link,
                pressed && (settings.reducedMotion ? { opacity: 0.92 } : styles.linkPressed),
              ]}
            >
              <View style={styles.linkCopy}>
                <Text style={styles.linkText}>{label}</Text>
                <Text style={styles.linkDescription}>{description}</Text>
              </View>
              <Text accessibilityElementsHidden style={styles.arrow}>
                ›
              </Text>
            </Pressable>
          ))}
        </View>
        <RepeatInstruction voice={voice} />
      </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  header: { gap: spacing.xs, paddingTop: spacing.sm },
  eyebrow: { color: colors.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1.75 },
  title: {
    color: colors.text,
    fontSize: 42,
    lineHeight: 48,
    fontWeight: '900',
    letterSpacing: -1.2,
  },
  subtitle: { color: colors.textMuted, fontSize: 18, lineHeight: 26 },
  hero: {
    flex: 1,
    minHeight: 235,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  voiceStatus: { alignItems: 'center' },
  voiceLabel: { color: colors.emerald, fontSize: 10, fontWeight: '800', letterSpacing: 1.8 },
  primary: { gap: spacing.sm },
  scanHint: { color: colors.textMuted, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  links: { marginTop: spacing.lg, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  link: {
    width: '48%',
    minHeight: 76,
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(16,32,25,0.72)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  linkPressed: { backgroundColor: colors.surfaceStrong, transform: [{ scale: 0.98 }] },
  linkCopy: { flex: 1, gap: 3 },
  linkText: { color: colors.text, fontSize: 16, fontWeight: '800' },
  linkDescription: { color: colors.textMuted, fontSize: 11 },
  arrow: { color: colors.emerald, fontSize: 25, marginLeft: 4 },
});
