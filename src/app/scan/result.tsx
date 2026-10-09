import { isSpecimenDecision } from '@/security/SpecimenDecision';
import { voiceRouter as router } from '@/accessibility/voiceNavigation';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text as NativeText, View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { haptics } from '@/accessibility/haptics';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { DepthButton, Screen } from '@/components/ui';
import { ScanResultSummary } from '@/components/ScanResultSummary';
import { resultReasons } from '@/components/resultCopy';
import { useScan } from '@/contexts/ScanContext';
import { useSettings } from '@/contexts/SettingsContext';
import { colors, spacing } from '@/theme';
import { apiRequest } from '@/api/client';
import { MODEL_CLASSES, isRecognitionSuccess } from '@/types/recognition';
import { predictionSeparation } from '@/decision/DenominationEvidence';
import { qualityGuidance } from '@/camera/QualityGuidance';
import { securityVoiceMessage } from '@/security/SecurityVoiceMessage';

export default function Result() {
  const { state } = useScan();
  return <ScanResult key={state.scanId ?? 'idle'} />;
}

function ScanResult() {
  const { state, resetScan, beginOtherSide, getTransaction } = useScan();
  const { settings, t } = useSettings();
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [showSecurityDetails, setShowSecurityDetails] = useState(false);
  const decision = state.decision;
  const invalid = decision?.status === 'INVALID_CURRENCY_NOTE';
  const success = Boolean(decision && isRecognitionSuccess(decision));
  const security = decision?.visualSecurity;
  const diagnostics =
    __DEV__ && decision?.predictionMode === 'on-device' ? state.diagnostics : null;

  const message = invalid
    ? t('unsupported2000Detected')
    : success
      ? `${decision?.finalDenomination} rupees.`
      : decision?.status === 'INSUFFICIENT_IMAGE'
        ? qualityGuidance(decision.reasonCodes)
        : decision?.status === 'MODEL_DISAGREEMENT'
          ? t('disagreement')
          : decision?.status === 'MODEL_UNAVAILABLE'
            ? t('modelNotInstalled')
            : decision?.status === 'LOW_CONFIDENCE'
              ? t('lowConfidence')
              : decision?.status === 'NO_CURRENCY_DETECTED'
                ? t('noCurrencyDetected')
                : decision?.status === 'MULTIPLE_NOTES'
                  ? t('multipleNotes')
                  : decision?.status === 'ANALYSIS_UNAVAILABLE'
                    ? t('analysisUnavailable')
                    : t('analysisFailed');

  const recogPercent =
    decision?.decisionSource === 'TFLITE_HIGH_CONFIDENCE' && state.evidence?.prediction
      ? Math.round(state.evidence.prediction.confidence * 100)
      : null;

  const failureReasonMessage =
    decision?.status === 'PROCESSING_ERROR'
      ? 'Denomination recognition could not be completed. Please try this scan again.'
      : decision?.status === 'INSUFFICIENT_IMAGE'
        ? qualityGuidance(decision.reasonCodes)
        : decision?.status === 'LOW_CONFIDENCE'
          ? decision.reasonCodes.includes('CURRENCY_DETECTED_DENOMINATION_UNCERTAIN')
            ? 'Currency note detected, but denomination is uncertain.'
            : 'I could not confidently identify the denomination. Please scan again in good lighting.'
          : decision?.status === 'MODEL_DISAGREEMENT'
            ? 'I could not confidently identify the denomination. Please scan again in good lighting.'
            : decision?.reasonCodes?.includes('NOTE_DETECTOR_NO_BOUNDARY')
              ? 'Hold one note in front of the rear camera and scan again.'
              : null;

  const specimen = Boolean(decision && isSpecimenDecision(decision));
  const announcement = specimen
    ? securityVoiceMessage('SPECIMEN_OR_SAMPLE', decision?.finalDenomination)
    : invalid
      ? securityVoiceMessage('INVALID', null, { isInvalid: true, unsupported2000: true })
      : !success
        ? securityVoiceMessage('INVALID', null, {
            isInvalid: true,
            unsupported2000: false,
            reasonMessage:
              failureReasonMessage ??
              (decision?.status === 'NO_CURRENCY_DETECTED' ? null : message),
          })
        : securityVoiceMessage(security?.assessment, decision?.finalDenomination, {
            reasons: resultReasons(security),
            status: security?.status,
          });

  const primaryLabel =
    specimen ||
    (success &&
      (security?.assessment === 'VISUALLY_CONSISTENT' || security?.assessment === 'SUSPICIOUS'))
      ? 'Scan Another Note'
      : t('scanAgain');
  const resultText = `${announcement} Choose ${primaryLabel} to check another note.`;
  const announceResult = settings.autoReadResults || decision?.status === 'MULTIPLE_NOTES';
  const priority =
    security?.assessment === 'SUSPICIOUS' ? ('CRITICAL' as const) : ('RESULT' as const);
  const voice = useScreenVoice(
    'result',
    decision && announceResult
      ? resultText
      : `Scan result. Choose Repeat result to hear this result, or ${primaryLabel} to check another note.`,
    state.scanId ?? undefined,
    priority,
  );
  const resultRef = useRef<ComponentRef<typeof NativeText>>(null);
  const feedbackOwner = useRef<string | null>(null);
  useEffect(() => {
    if (!decision || !voice.active || feedbackOwner.current === voice.owner?.id) return;
    feedbackOwner.current = voice.owner!.id;
    voice.focus(resultRef.current);
    void (security?.assessment === 'SUSPICIOUS'
      ? haptics.warning(settings.haptics)
      : success
        ? haptics.success(settings.haptics)
        : haptics.error(settings.haptics));
  }, [decision, voice, security?.assessment, settings.haptics, success]);

  useEffect(() => {
    if (__DEV__) {
      console.info('[CurrencyAI SecurityFlow] propagated', {
        scanId: state.scanId,
        decisionSecurity: decision?.visualSecurity?.assessment ?? 'ANALYSIS_UNAVAILABLE',
        scanContextSecurity: state.decision?.visualSecurity?.assessment ?? 'ANALYSIS_UNAVAILABLE',
        resultScreenSecurity: security?.assessment ?? 'ANALYSIS_UNAVAILABLE',
      });
    }
  }, [decision, security, state.decision, state.scanId]);

  const again = () => {
    voice.leave();
    resetScan();
    router.replace('/scan/camera');
  };

  const save = async () => {
    if (
      !decision ||
      saveState !== 'idle' ||
      !['VISUALLY_CONSISTENT', 'SUSPICIOUS', 'SPECIMEN_OR_SAMPLE'].includes(
        security?.assessment ?? '',
      )
    )
      return;
    const transaction = getTransaction(state.scanId);
    if (!transaction) return;
    setSaveState('saving');
    try {
      await apiRequest('/history', {
        method: 'POST',
        signal: transaction.signal,
        headers: { 'X-Scan-Id': transaction.scanId },
        body: JSON.stringify({
          denomination: decision.finalDenomination,
          confidenceLevel: decision.confidenceLevel,
          status: decision.status,
          predictionMode: decision.predictionMode,
          visualAssistance: security?.status ?? 'ANALYSIS_UNAVAILABLE',
          geminiResult: {
            status: specimen ? 'SPECIMEN' : security?.assessment === 'SUSPICIOUS' ? 'FAKE' : 'REAL',
            reasons: resultReasons(security),
          },
        }),
      });
      if (transaction.isCurrent('save-history') && voice.isCurrent()) {
        setSaveState('saved');
        voice.speak('SAVED', 'Scan saved to history.', 'INFORMATION', 'STATUS');
      }
    } catch {
      if (!transaction.isCurrent('save-history-error') || !voice.isCurrent()) return;
      setSaveState('idle');
      voice.error('The scan could not be saved. Try Save scan again.');
    }
  };

  if (!decision) {
    return (
      <Screen>
        <Text accessibilityLiveRegion="polite">{state.stage}</Text>
      </Screen>
    );
  }

  return (
    <Screen style={styles.screen}>
      <ScrollView
        style={styles.scroll}
        removeClippedSubviews={false}
        contentContainerStyle={styles.content}
      >
        {state.imageUri ? (
          <View style={styles.noteCard}>
            <Image
              source={{ uri: state.imageUri }}
              resizeMode="contain"
              style={styles.noteImage}
              accessibilityLabel="The currency note used for this analysis"
            />
            <Text style={styles.noteLabel}>SCANNED NOTE</Text>
          </View>
        ) : null}
        <ScanResultSummary
          decision={decision}
          announcement={announcement}
          failureMessage={failureReasonMessage ?? message}
          resultRef={resultRef}
          largeText={settings.largeText}
        />
        <DepthButton
          accessibilityLabel={primaryLabel}
          accessibilityHint="Opens the scanner with fresh voice guidance"
          onPress={again}
        >
          {primaryLabel}
        </DepthButton>

        {__DEV__ && showSecurityDetails ? (
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.devMeta}
          >
            <Text style={styles.diagnosticTitle}>Result diagnostics (development only)</Text>
            <Text style={styles.diagnosticText}>
              Recognition confidence:{' '}
              {recogPercent !== null ? `${recogPercent}%` : decision.confidenceLevel}
            </Text>
            <Text style={styles.diagnosticText}>
              Decision source: {decision.decisionSource ?? '—'}
            </Text>
            <Text style={styles.diagnosticText}>
              Visual assessment confidence: {security?.confidence ?? '—'}
            </Text>
            <Text style={styles.diagnosticText}>
              Security status: {security?.assessment ?? security?.status ?? '—'}
            </Text>
            {__DEV__ && showSecurityDetails ? (
              <View style={styles.features}>
                {security?.features.length ? (
                  security.features.map((feature) => (
                    <View
                      accessible
                      accessibilityLabel={`${feature.label}. ${feature.status}. ${feature.detail}`}
                      key={`${feature.id}-${feature.label}`}
                      style={styles.feature}
                    >
                      <Text
                        style={[
                          styles.featureMark,
                          feature.status === 'REQUIRES_CHECK' && styles.featureWarning,
                        ]}
                      >
                        {feature.status === 'CONSISTENT'
                          ? '✓'
                          : feature.status === 'REQUIRES_CHECK'
                            ? '?'
                            : '—'}
                      </Text>
                      <View style={styles.featureCopy}>
                        <Text style={styles.featureLabel}>{feature.label}</Text>
                        <Text style={styles.featureDetail}>{feature.detail}</Text>
                      </View>
                    </View>
                  ))
                ) : (
                  <Text style={styles.featureDetail}>{t('visualAnalysisUnavailable')}</Text>
                )}
              </View>
            ) : null}
          </View>
        ) : null}

        {diagnostics && showSecurityDetails ? (
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.diagnostics}
          >
            <Text style={styles.diagnosticTitle}>TFLite diagnostics (development only)</Text>
            <View
              style={{
                marginBottom: 12,
                padding: 10,
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                borderRadius: 8,
                gap: 4,
              }}
            >
              <Text style={[styles.diagnosticText, { fontWeight: 'bold', color: '#6ee7b7' }]}>
                Selected ROI: {diagnostics.selectedRoiSource ?? '—'}
              </Text>
              <Text style={styles.diagnosticText}>
                Top: ₹{diagnostics.predictedClass ?? '—'} —{' '}
                {diagnostics.confidence !== null && diagnostics.confidence !== undefined
                  ? `${(diagnostics.confidence * 100).toFixed(2)}%`
                  : '—'}
              </Text>
              <Text style={styles.diagnosticText}>
                Second: ₹{diagnostics.secondClass ?? '—'} —{' '}
                {diagnostics.secondConfidence !== null && diagnostics.secondConfidence !== undefined
                  ? `${(diagnostics.secondConfidence * 100).toFixed(2)}%`
                  : '—'}
              </Text>
              <Text style={styles.diagnosticText}>
                Margin:{' '}
                {diagnostics.margin !== null && diagnostics.margin !== undefined
                  ? `${(diagnostics.margin * 100).toFixed(2)}%`
                  : '—'}
              </Text>
              <Text style={styles.diagnosticText}>
                OCR:{' '}
                {(diagnostics.ocr as any)?.denominationCandidate
                  ? `₹${(diagnostics.ocr as any).denominationCandidate} / ${(diagnostics.ocr as any)?.denominationEvidence?.reliability ?? 'WEAK'}`
                  : 'None'}
              </Text>
              <Text style={styles.diagnosticText}>
                Gemini:{' '}
                {(diagnostics.denominationAssessment as any)?.confidence
                  ? `₹${(diagnostics.denominationAssessment as any)?.denomination ?? (diagnostics.denominationAssessment as any)?.detected ?? '—'} / ${(diagnostics.denominationAssessment as any)?.confidence}`
                  : 'None'}
              </Text>
              <Text style={[styles.diagnosticText, { fontWeight: 'bold', color: '#93c5fd' }]}>
                Final fusion: {decision?.finalDenomination ? `₹${decision.finalDenomination}` : '—'}{' '}
                / {decision?.status ?? '—'} ({decision?.decisionSource ?? '—'})
              </Text>
            </View>
            {diagnostics.uploadPreview ? (
              <View>
                <Text style={styles.diagnosticText}>
                  Exact high-resolution Gemini upload copy: {diagnostics.uploadPreview.width} ×{' '}
                  {diagnostics.uploadPreview.height}
                </Text>
                <Image
                  source={{ uri: diagnostics.uploadPreview.uri }}
                  resizeMode="contain"
                  style={{ width: '100%', height: 180 }}
                  accessibilityLabel="High-resolution security upload preview"
                />
              </View>
            ) : null}
            <Text selectable style={styles.diagnosticText}>
              {JSON.stringify(
                {
                  extraction: diagnostics.extraction,
                  quality: diagnostics.quality,
                  ocrStatus: diagnostics.ocrStatus,
                  ocr: diagnostics.ocr,
                  geminiStatus: diagnostics.geminiStatus,
                  denominationAssessment: diagnostics.denominationAssessment ?? null,
                  predictionSeparation: predictionSeparation(state.evidence?.prediction ?? null),
                  decisionSource: decision?.decisionSource ?? null,
                  finalStatus: decision?.status,
                  visualSecurity: decision?.visualSecurity,
                },
                null,
                2,
              )}
            </Text>
            {[
              ['Original capture', state.imageUri],
              ['High-resolution ROI / OCR / security source', diagnostics.highResolutionUri],
            ].map(([label, uri]) =>
              uri ? (
                <View key={label}>
                  <Text style={styles.diagnosticText}>{label}</Text>
                  <Image
                    source={{ uri }}
                    resizeMode="contain"
                    style={{ width: '100%', height: 180 }}
                    accessibilityLabel={label ?? undefined}
                  />
                </View>
              ) : null,
            )}
            <Text style={styles.diagnosticText}>
              Model loaded: {diagnostics.modelLoaded ? 'YES' : 'NO'}
            </Text>
            <Text style={styles.diagnosticText}>Preprocessing: {diagnostics.preprocessing}</Text>
            <Text style={styles.diagnosticText}>
              Inference executed: {diagnostics.inferenceExecuted ? 'YES' : 'NO'}
            </Text>
            <Text style={styles.diagnosticText}>
              Predicted class: {diagnostics.predictedClass ?? '—'}
            </Text>
            <Text style={styles.diagnosticText}>Confidence: {diagnostics.confidence ?? '—'}</Text>
            {MODEL_CLASSES.map((className, index) => (
              <Text key={className} style={styles.diagnosticText}>
                {className}: {diagnostics.scores?.[index] ?? '—'}
              </Text>
            ))}
          </View>
        ) : null}

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Repeat result"
            accessibilityHint="Reads the denomination and final assessment for this scan"
            style={styles.secondaryButton}
            onPress={() => {
              voice.speak(
                'REPEAT_RESULT',
                resultText,
                security?.assessment === 'SUSPICIOUS' ? 'CRITICAL_WARNING' : 'DENOMINATION_RESULT',
                priority,
                true,
              );
            }}
          >
            <Text style={[styles.secondaryText, settings.largeText && styles.largeAction]}>
              Repeat result
            </Text>
          </Pressable>
          {success && (state.evidence || state.firstSide) ? (
            <Pressable
              accessibilityRole="button"
              style={styles.secondaryButton}
              onPress={() => {
                voice.leave();
                beginOtherSide();
                router.replace('/scan/camera');
              }}
            >
              <Text style={[styles.secondaryText, settings.largeText && styles.largeAction]}>
                {state.firstSide ? 'Retake other side' : 'Scan other side'}
              </Text>
            </Pressable>
          ) : null}
          {success &&
          ['VISUALLY_CONSISTENT', 'SUSPICIOUS', 'SPECIMEN_OR_SAMPLE'].includes(
            security?.assessment ?? '',
          ) ? (
            <Pressable
              accessibilityRole="button"
              style={styles.secondaryButton}
              accessibilityLabel={
                saveState === 'saved' ? 'Scan saved to history' : 'Save scan to history'
              }
              accessibilityState={{ disabled: saveState !== 'idle', busy: saveState === 'saving' }}
              disabled={saveState !== 'idle'}
              onPress={save}
            >
              <Text style={[styles.secondaryText, settings.largeText && styles.largeAction]}>
                {saveState === 'saving'
                  ? t('saving')
                  : saveState === 'saved'
                    ? t('saved')
                    : 'Save scan'}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Return to CurrencyAI Home"
            style={styles.secondaryButton}
            onPress={() => router.replace('/(tabs)/home')}
          >
            <Text style={[styles.secondaryText, settings.largeText && styles.largeAction]}>
              {t('home')}
            </Text>
          </Pressable>
          {__DEV__ ? (
            <Pressable
              accessibilityRole="button"
              style={styles.developerButton}
              accessibilityState={{ expanded: showSecurityDetails }}
              onPress={() => setShowSecurityDetails((value) => !value)}
            >
              <Text style={styles.secondaryText}>
                {showSecurityDetails ? 'Hide developer diagnostics' : 'Show developer diagnostics'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingBottom: 0 },
  scroll: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  noteCard: {
    width: '100%',
    height: 170,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(0,0,0,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteImage: { width: '100%', height: '100%' },
  noteLabel: {
    position: 'absolute',
    left: 12,
    bottom: 10,
    overflow: 'hidden',
    color: '#F3FFF8',
    backgroundColor: 'rgba(2,10,7,0.7)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs },
  secondaryButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: 12,
  },
  secondaryText: {
    color: colors.textMuted,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
  largeAction: { fontSize: 18 },
  developerButton: { width: '100%', minHeight: 48, padding: spacing.sm, justifyContent: 'center' },
  devMeta: { width: '100%', padding: spacing.md, gap: spacing.xs },
  features: { width: '100%', gap: spacing.sm, marginTop: spacing.md },
  feature: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  featureMark: { color: colors.emerald, fontSize: 22, fontWeight: '900', width: 26 },
  featureWarning: { color: colors.warning },
  featureCopy: { flex: 1, gap: 3 },
  featureLabel: { color: colors.text, fontSize: 16, fontWeight: '800' },
  featureDetail: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  diagnostics: {
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    gap: 3,
  },
  diagnosticTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  diagnosticText: { color: colors.textMuted, fontSize: 13 },
});
