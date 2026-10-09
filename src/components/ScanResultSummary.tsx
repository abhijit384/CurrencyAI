import { isSpecimenDecision } from '@/security/SpecimenDecision';
import { useEffect, type ComponentRef, type Ref } from 'react';
import { StyleSheet, Text as NativeText, View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { ResultRevealCard, StatusPill } from '@/components/ui';
import { resultReasons } from '@/components/resultCopy';
import { palette, spacing } from '@/theme';
import { useSettings } from '@/contexts/SettingsContext';
import { isRecognitionSuccess, type RecognitionDecision } from '@/types/recognition';

/** Renders an existing decision; it never calculates denomination or authenticity. */
export function ScanResultSummary({
  decision,
  announcement,
  failureMessage,
  resultRef,
  largeText = false,
}: {
  decision: RecognitionDecision;
  announcement: string;
  failureMessage: string;
  resultRef?: Ref<ComponentRef<typeof NativeText>>;
  largeText?: boolean;
}) {
  const { theme, settings } = useSettings();
  const current = palette(theme);
  const success = isRecognitionSuccess(decision);
  const security = decision.visualSecurity;
  const specimen = isSpecimenDecision(decision);
  const invalid =
    decision.status === 'INVALID_CURRENCY_NOTE' || decision.status === 'NO_CURRENCY_DETECTED';
  const processing =
    success && (security.status === 'PROCESSING' || security.assessment === 'PROCESSING');
  const real = !specimen && success && !processing && security.assessment === 'VISUALLY_CONSISTENT';
  const fake = !specimen && success && !processing && security.assessment === 'SUSPICIOUS';
  const status = specimen
    ? 'SPECIMEN'
    : invalid
      ? 'INVALID'
      : real
        ? 'REAL'
        : fake
          ? 'FAKE'
          : processing
            ? 'CHECKING NOTE'
            : 'UNABLE TO VERIFY';
  const reasons = success || specimen ? resultReasons(security) : [];
  const tone = [
    real ? styles.real : fake || invalid || specimen ? styles.fake : styles.unable,
    theme === 'light' && real ? { backgroundColor: '#E1F4E7', borderColor: '#83B99A' } : null,
    theme === 'light' && (fake || invalid || specimen)
      ? { backgroundColor: '#FCEAEA', borderColor: '#D79A9A' }
      : null,
  ];
  const reveal = useSharedValue(settings.reducedMotion ? 1 : 0);
  useEffect(() => {
    reveal.value = settings.reducedMotion ? 1 : withTiming(1, { duration: 320 });
  }, [reveal, settings.reducedMotion, decision.scanId]);
  const revealStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ translateY: (1 - reveal.value) * 12 }, { scale: 0.985 + reveal.value * 0.015 }],
  }));

  useEffect(() => {
    if (!__DEV__) return;
    const selected = success || specimen ? resultReasons(security) : [];
    // Log the exact strings at the presentation boundary, never images/API payloads.
    console.info('[CurrencyAI Result UI]', {
      scanId: decision.scanId,
      reasonCount: selected.length,
      reasons: selected,
      sourceReasons: {
        observations: security.observations ?? [],
        suspiciousObservations: security.suspiciousObservations ?? [],
        limitations: security.limitations ?? [],
        featureDetails: security.features.map((feature) => feature.detail),
        message: security.message,
      },
      upstreamReasons: {
        observations: decision.securityAssessment?.observations ?? [],
        suspiciousObservations: decision.securityAssessment?.suspiciousObservations ?? [],
        limitations: decision.securityAssessment?.limitations ?? [],
        recoveryObservations:
          decision.secondaryDenominationEvidence?.securityAssessment?.observations ?? [],
      },
    });
  }, [decision, security, success, specimen]);

  return (
    <Animated.View style={[{ width: '100%' }, revealStyle]}>
      <ResultRevealCard>
        {decision.isDemo ? <StatusPill>Demo prediction</StatusPill> : null}
        {success ? (
          <View style={styles.denomination}>
            <Text
              ref={resultRef}
              accessible
              accessibilityRole="header"
              accessibilityLabel={announcement}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
              style={[styles.amount, { color: current.gold }]}
            >
              ₹{decision.finalDenomination}
            </Text>
            <Text style={[styles.label, { color: current.textMuted }]}>Denomination</Text>
            <Text style={[styles.words, { color: current.text }]}>
              {decision.finalDenomination} Rupees
            </Text>
          </View>
        ) : null}

        <View
          accessible={success}
          accessibilityLabel={success ? status : undefined}
          accessibilityRole={success ? 'header' : undefined}
          style={[styles.status, tone]}
        >
          <Text
            accessible={false}
            style={[
              styles.statusIcon,
              real
                ? { color: current.emerald }
                : fake || invalid || specimen
                  ? { color: current.danger }
                  : { color: current.warning },
            ]}
          >
            {real ? '✓' : fake || invalid || specimen ? '✗' : '?'}
          </Text>
          <Text
            ref={!success ? resultRef : undefined}
            accessible={!success}
            accessibilityRole={!success ? 'header' : undefined}
            accessibilityLabel={!success ? announcement : undefined}
            style={[
              styles.statusText,
              real
                ? { color: current.emerald }
                : fake || invalid || specimen
                  ? { color: current.danger }
                  : { color: current.warning },
            ]}
          >
            {status}
          </Text>
        </View>

        {specimen ? (
          <Text style={[styles.body, { color: current.textMuted }, largeText && styles.largeBody]}>
            Not Valid Currency. This is not valid circulating currency.
          </Text>
        ) : null}
        {invalid ? (
          <Text style={[styles.body, { color: current.textMuted }, largeText && styles.largeBody]}>
            No supported currency note was detected.
          </Text>
        ) : (
          <View style={styles.why}>
            <Text style={[styles.whyTitle, { color: current.text }]}>
              {real ? 'Why Real' : fake ? 'Why Fake' : 'Why'}
            </Text>
            {(success || specimen) && (real || fake || specimen) ? (
              reasons.length ? (
                reasons.map((reason) => (
                  <View key={reason} style={styles.reason}>
                    <Text
                      accessible={false}
                      style={[
                        styles.reasonIcon,
                        { color: real ? current.emerald : current.danger },
                      ]}
                    >
                      {real ? '✓' : '✗'}
                    </Text>
                    <View style={styles.reasonCopy}>
                      <Text
                        selectable
                        style={[
                          styles.reasonText,
                          { color: current.text },
                          largeText && styles.largeBody,
                        ]}
                      >
                        {reason}
                      </Text>
                    </View>
                  </View>
                ))
              ) : (
                <Text style={[styles.body, { color: current.textMuted }]}>
                  No supporting observations were provided for this scan.
                </Text>
              )
            ) : (
              <Text
                style={[styles.body, { color: current.textMuted }, largeText && styles.largeBody]}
              >
                {success
                  ? processing
                    ? 'Analyzing visible security features…'
                    : (reasons[0] ??
                      'The denomination was recognized, but visual analysis could not be completed.')
                  : failureMessage}
              </Text>
            )}
          </View>
        )}
        {decision.status === 'INVALID_CURRENCY_NOTE' ? (
          <Text style={[styles.supported, { color: current.textMuted }]}>
            ₹2000 is not supported by CurrencyAI.
          </Text>
        ) : null}
        {success && !processing ? (
          <Text style={[styles.disclaimer, { color: current.textMuted }]}>
            Automated visual assessment — not a guarantee of authenticity.
          </Text>
        ) : null}
      </ResultRevealCard>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  denomination: { width: '100%', alignItems: 'center', gap: spacing.xs },
  amount: {
    width: '100%',
    textAlign: 'center',
    fontSize: 76,
    fontWeight: '900',
  },
  label: {
    width: '100%',
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
  },
  words: {
    width: '100%',
    textAlign: 'center',
    fontSize: 21,
    fontWeight: '700',
  },
  status: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 18,
    borderWidth: 1,
  },
  real: { backgroundColor: 'rgba(48,217,139,0.09)', borderColor: 'rgba(48,217,139,0.38)' },
  fake: { backgroundColor: 'rgba(255,107,118,0.09)', borderColor: 'rgba(255,107,118,0.42)' },
  unable: { backgroundColor: 'rgba(243,201,105,0.08)', borderColor: 'rgba(243,201,105,0.3)' },
  positiveText: {},
  warningText: {},
  neutralText: {},
  statusIcon: { fontSize: 25, fontWeight: '800' },
  statusText: {
    flexShrink: 1,
    textAlign: 'center',
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: 1,
  },
  why: { width: '100%', flexShrink: 0, gap: spacing.sm, marginTop: spacing.xs },
  whyTitle: { fontSize: 18, fontWeight: '800', marginBottom: 2 },
  reason: {
    width: '100%',
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    overflow: 'visible',
  },
  reasonCopy: { flex: 1, minWidth: 0, alignSelf: 'stretch', overflow: 'visible' },
  reasonIcon: { minWidth: 19, flexShrink: 0, fontSize: 19, fontWeight: '800', lineHeight: 24 },
  reasonText: {
    width: '100%',
    flexShrink: 1,
    fontSize: 16,
    lineHeight: 24,
    includeFontPadding: false,
  },
  body: {
    alignSelf: 'stretch',
    flexShrink: 0,
    fontSize: 16,
    lineHeight: 24,
  },
  largeBody: { fontSize: 19, lineHeight: 29 },
  supported: { fontSize: 15, textAlign: 'center' },
  disclaimer: {
    alignSelf: 'stretch',
    flexShrink: 0,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
});
