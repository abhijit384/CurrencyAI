import { voiceRouter as router } from '@/accessibility/voiceNavigation';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { CurrencyOrb, DepthButton, GlassPanel, Screen, VoiceWave } from '@/components/ui';
import { useHomeVoice } from '@/accessibility/useHomeVoice';
import { useAuth } from '@/contexts/AuthContext';
import { greeting } from '@/accessibility/greeting';
import { RepeatInstruction } from '@/accessibility/VoiceControls';
import { useSettings } from '@/contexts/SettingsContext';
import { useScan } from '@/contexts/ScanContext';
import { palette, spacing } from '@/theme';
import { preloadCurrencyModel } from '@/ml/TFLiteCurrencyRecognitionModel';
import { ScanUploadButtons } from '@/components/ScanUploadButtons';
export default function Home() {
  const voice = useHomeVoice();
  const { user } = useAuth();
  const { settings, t, theme } = useSettings();
  const current = palette(theme);
  const { resetScan } = useScan();
  useEffect(() => {
    preloadCurrencyModel();
  }, []);
  const destinations = [
    [t('history'), '/(tabs)/history', t('recentScans')],
    [t('howItWorks'), '/how-it-works', t('recognitionProcess')],
    [t('settings'), '/(tabs)/settings', t('accessibilityAndVoice')],
    [t('profile'), '/(tabs)/profile', t('accountAndPrivacy')],
    ['Customer care', '/customer-care', 'FAQs and private email support'],
  ] as const;
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: spacing.lg }}>
        <View style={styles.header}>
          <View style={styles.greetingRow}>
            <View style={[styles.onlineDot, { backgroundColor: current.emerald }]} />
            <Text style={[styles.greeting, { color: current.textMuted }]} accessibilityRole="text">
              {greeting(user?.name)}
            </Text>
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: current.text }]}>
            {t('appName')}
          </Text>
          <Text style={[styles.subtitle, { color: current.textMuted }]}>{t('tagline')}</Text>
        </View>
        <GlassPanel style={styles.hero}>
          <View style={styles.heroCopy}>
            <Text style={[styles.eyebrow, { color: current.gold }]}>{t('productEyebrow')}</Text>
            <Text style={[styles.heroTitle, { color: current.text }]}>
              A clearer way to check each note
            </Text>
            <Text style={[styles.heroDescription, { color: current.textMuted }]}>
              Guided recognition with evidence you can review.
            </Text>
          </View>
          <View style={styles.heroArt}>
            <CurrencyOrb reducedMotion={settings.reducedMotion} />
          </View>
          <View style={[styles.voiceStatus, { borderTopColor: current.border }]}>
            <VoiceWave enabled={settings.voiceGuidance} />
            <Text style={[styles.voiceLabel, { color: current.emerald }]}>
              {settings.voiceGuidance ? t('voiceReady') : 'Voice guidance off'}
            </Text>
          </View>
        </GlassPanel>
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
          <Text style={[styles.scanHint, { color: current.textMuted }]}>{t('scanHint')}</Text>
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
                {
                  borderColor: current.border,
                  backgroundColor:
                    theme === 'light' ? 'rgba(255,255,255,0.9)' : 'rgba(16,32,25,0.72)',
                },
                pressed && (settings.reducedMotion ? { opacity: 0.92 } : styles.linkPressed),
              ]}
            >
              <View style={styles.linkCopy}>
                <Text style={[styles.linkText, { color: current.text }]}>{label}</Text>
                <Text style={[styles.linkDescription, { color: current.textMuted }]}>
                  {description}
                </Text>
              </View>
              <Text accessibilityElementsHidden style={[styles.arrow, { color: current.emerald }]}>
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
  header: { gap: spacing.xs, paddingTop: spacing.md, paddingBottom: spacing.sm },
  greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  onlineDot: { width: 8, height: 8, borderRadius: 4 },
  greeting: { fontSize: 15, fontWeight: '600', letterSpacing: 0.2 },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.75, textTransform: 'uppercase' },
  title: {
    fontSize: 38,
    lineHeight: 44,
    fontWeight: '900',
    letterSpacing: -0.9,
  },
  subtitle: { fontSize: 16, lineHeight: 23 },
  hero: {
    minHeight: 292,
    padding: spacing.lg,
    gap: spacing.sm,
    borderRadius: 32,
  },
  heroCopy: { gap: spacing.xs, maxWidth: 270, zIndex: 1 },
  heroTitle: { fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.35 },
  heroDescription: { fontSize: 14, lineHeight: 20 },
  heroArt: { alignItems: 'flex-end', marginTop: -48, marginRight: 4, marginBottom: -7 },
  voiceStatus: {
    marginTop: 2,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  voiceLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  primary: { gap: spacing.sm },
  scanHint: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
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
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  linkPressed: { transform: [{ scale: 0.98 }] },
  linkCopy: { flex: 1, gap: 3 },
  linkText: { fontSize: 16, fontWeight: '800' },
  linkDescription: { fontSize: 11 },
  arrow: { fontSize: 25, marginLeft: 4 },
});
