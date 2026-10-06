import { isSpecimenDecision } from '@/security/SpecimenDecision';
import { useEffect, type Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ResultRevealCard, StatusPill } from '@/components/ui';
import { resultReasons } from '@/components/resultCopy';
import { colors, spacing } from '@/theme';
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
  resultRef?: Ref<Text>;
  largeText?: boolean;
}) {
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
  const tone = real ? styles.real : fake || invalid || specimen ? styles.fake : styles.unable;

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
            style={styles.amount}
          >
            ₹{decision.finalDenomination}
          </Text>
          <Text style={styles.label}>Denomination</Text>
          <Text style={styles.words}>{decision.finalDenomination} Rupees</Text>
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
              ? styles.positiveText
              : fake || invalid || specimen
                ? styles.warningText
                : styles.neutralText,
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
              ? styles.positiveText
              : fake || invalid || specimen
                ? styles.warningText
                : styles.neutralText,
          ]}
        >
          {status}
        </Text>
      </View>

      {specimen ? (
        <Text style={[styles.body, largeText && styles.largeBody]}>
          Not Valid Currency. This is not valid circulating currency.
        </Text>
      ) : null}
      {invalid ? (
        <Text style={[styles.body, largeText && styles.largeBody]}>
          No supported currency note was detected.
        </Text>
      ) : (
        <View style={styles.why}>
          <Text style={styles.whyTitle}>{real ? 'Why Real' : fake ? 'Why Fake' : 'Why'}</Text>
          {(success || specimen) && (real || fake || specimen) ? (
            reasons.length ? (
              reasons.map((reason) => (
                <View key={reason} style={styles.reason}>
                  <Text
                    accessible={false}
                    style={[styles.reasonIcon, real ? styles.positiveText : styles.warningText]}
                  >
                    {real ? '✓' : '✗'}
                  </Text>
                  <Text style={[styles.reasonText, largeText && styles.largeBody]}>{reason}</Text>
                </View>
              ))
            ) : (
              <Text style={styles.body}>
                No supporting observations were provided for this scan.
              </Text>
            )
          ) : (
            <Text style={[styles.body, largeText && styles.largeBody]}>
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
        <Text style={styles.supported}>₹2000 is not supported by CurrencyAI.</Text>
      ) : null}
      {success && !processing ? (
        <Text style={styles.disclaimer}>
          Automated visual assessment — not a guarantee of authenticity.
        </Text>
      ) : null}
    </ResultRevealCard>
  );
}

const styles = StyleSheet.create({
  denomination: { width: '100%', alignItems: 'center', gap: spacing.xs },
  amount: {
    width: '100%',
    textAlign: 'center',
    color: colors.gold,
    fontSize: 76,
    fontWeight: '900',
  },
  label: {
    width: '100%',
    textAlign: 'center',
    color: colors.textMuted,
    fontSize: 16,
    fontWeight: '600',
  },
  words: {
    width: '100%',
    textAlign: 'center',
    color: colors.text,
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
  positiveText: { color: colors.emerald },
  warningText: { color: colors.danger },
  neutralText: { color: colors.warning },
  statusIcon: { fontSize: 25, fontWeight: '800' },
  statusText: {
    flexShrink: 1,
    textAlign: 'center',
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: 1,
  },
  why: { width: '100%', flexShrink: 0, gap: spacing.sm, marginTop: spacing.xs },
  whyTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginBottom: 2 },
  reason: {
    width: '100%',
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  reasonIcon: { minWidth: 19, flexShrink: 0, fontSize: 19, fontWeight: '800', lineHeight: 24 },
  reasonText: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    color: colors.text,
    fontSize: 16,
    lineHeight: 24,
  },
  body: {
    alignSelf: 'stretch',
    flexShrink: 0,
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 24,
  },
  largeBody: { fontSize: 19, lineHeight: 29 },
  supported: { color: colors.textMuted, fontSize: 15, textAlign: 'center' },
  disclaimer: {
    alignSelf: 'stretch',
    flexShrink: 0,
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
});
