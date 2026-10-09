import { useNavigation } from 'expo-router';
import { voiceRouter as router } from '@/accessibility/voiceNavigation';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { ApiError, apiRequest } from '@/api/client';
import { CurrencyDecisionEngine } from '@/decision/CurrencyDecisionEngine';
import { GlassPanel, ProcessingRing, ScanFrame, Screen } from '@/components/ui';
import { useScan } from '@/contexts/ScanContext';
import { useSettings } from '@/contexts/SettingsContext';
import {
  isRecognitionSuccess,
  type RecognitionDecision,
  type PredictionMode,
} from '@/types/recognition';
import { palette, spacing } from '@/theme';
import { RECOGNITION_MODE } from '@/config/environment';
import { unknownAcceptableQuality } from '@/camera/ImageQualityAnalyzer';
import { recognizeOnDevice } from '@/scan/recognizeOnDevice';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import { RepeatInstruction } from '@/accessibility/VoiceControls';
import { StaleScanError } from '@/scan/ScanLifecycle';

export default function Processing() {
  const { state, runScan, getTransaction } = useScan();
  const { settings, theme } = useSettings();
  const current = palette(theme);
  const scanId = state.scanId;
  const navigation = useNavigation();
  const currentVoice = useRef<ReturnType<typeof useScreenVoice> | null>(null);
  const processingMessage =
    state.phase === 'SECURITY_ANALYZING'
      ? voiceStrings.security
      : state.phase === 'DENOMINATION_RECOVERY'
        ? voiceStrings.recovery
        : voiceStrings.processing;
  const voice = useScreenVoice('processing', processingMessage, scanId ?? undefined, 'STATUS');
  useLayoutEffect(() => {
    currentVoice.current = voice;
  }, [voice]);
  useEffect(() => {
    if (
      voice.active &&
      state.decision &&
      scanId &&
      getTransaction(scanId)?.isCurrent('resume-result')
    )
      router.replace('/scan/result');
  }, [voice, state.decision, scanId, getTransaction]);
  useEffect(() => {
    if (!voice.active) return;
    if (state.phase === 'DENOMINATION_RECOVERY')
      voice.speak('IDENTIFY_DENOMINATION', voiceStrings.recovery, 'PROCESSING', 'STATUS');
    else if (state.phase === 'SECURITY_ANALYZING')
      voice.speak('CHECK_SECURITY', voiceStrings.security, 'PROCESSING', 'STATUS');
  }, [state.phase, voice]);
  const reminderScan = useRef<string | null>(null);
  useEffect(() => {
    if (!voice.active || reminderScan.current === scanId) return;
    const timer = setTimeout(() => {
      if (voice.isCurrent()) {
        reminderScan.current = scanId;
        voice.speak('STILL_PROCESSING', voiceStrings.stillProcessing, 'PROCESSING', 'STATUS');
      }
    }, 20000);
    return () => clearTimeout(timer);
  }, [voice, state.phase, scanId]);
  useEffect(() => {
    if (!scanId) return;
    let subscribed = true;
    const transaction = getTransaction(scanId);
    if (!transaction) return;
    const run = async () => {
      const mode = RECOGNITION_MODE as PredictionMode;
      let decision: RecognitionDecision;
      try {
        if (!state.imageUri) throw new Error('IMAGE_DATA_MISSING');
        if (mode === 'mock') {
          decision = new CurrencyDecisionEngine().decide({
            ml: {
              classIndex: 3,
              className: '100',
              confidence: 0.91,
              scores: [0, 0, 0, 0.91, 0.03, 0.02, 0.02, 0.02],
              modelVersion: 'demo-only',
            },
            ocr: null,
            gemini: null,
            quality: unknownAcceptableQuality(),
            predictionMode: 'mock',
            mlAvailable: true,
          });
        } else if (mode === 'backend') {
          if (!state.imageBase64) throw new Error('IMAGE_DATA_MISSING');
          decision = await transaction.work('recognition', () =>
            apiRequest<RecognitionDecision>('/analysis/image', {
              method: 'POST',
              body: JSON.stringify({ imageBase64: state.imageBase64 }),
              signal: transaction.signal,
              headers: { 'X-Scan-Id': scanId },
            }),
          );
        } else {
          decision = await recognizeOnDevice(
            state.imageUri,
            { width: state.imageWidth, height: state.imageHeight },
            (stage) => transaction.update({ stage }),
            (update) => transaction.setDiagnostics(update),
            state.geometry,
            (evidence) => transaction.update({ evidence }),
            transaction,
          );
        }
      } catch (error) {
        if (error instanceof StaleScanError) {
          throw error;
        }
        transaction.check('processing-failure');
        const primaryModelUnavailable =
          error instanceof ApiError && error.serverCode === 'PRIMARY_MODEL_UNAVAILABLE';
        const reasonCode =
          error instanceof ApiError
            ? (error.serverCode ?? error.code)
            : error instanceof Error
              ? error.message
              : 'UNKNOWN_ERROR';
        console.warn(`[CurrencyAI][scan=${scanId}] processing-failed`, { scanId, reasonCode });
        decision = {
          status: primaryModelUnavailable ? 'MODEL_UNAVAILABLE' : 'PROCESSING_ERROR',
          finalDenomination: null,
          confidenceLevel: null,
          reasonCodes: [reasonCode],
          needsRetake: !primaryModelUnavailable,
          predictionMode: mode,
          isDemo: false,
          visualSecurity: {
            status: 'ANALYSIS_UNAVAILABLE',
            reasonCode: 'DENOMINATION_NOT_RESOLVED',
            message: 'Security analysis was not started because denomination recognition failed.',
            features: [],
          },
        };
      }
      transaction.check('final-result');
      // First-side evidence is present only for an explicitly requested reverse capture.
      if (
        state.firstDecision &&
        isRecognitionSuccess(state.firstDecision) &&
        decision.status !== 'INVALID_CURRENCY_NOTE' &&
        (!isRecognitionSuccess(decision) ||
          decision.finalDenomination !== state.firstDecision.finalDenomination)
      ) {
        decision = {
          ...state.firstDecision,
          reasonCodes: [...state.firstDecision.reasonCodes, 'SECOND_SIDE_NOT_CONFIRMED'],
        };
      }
      return decision;
    };
    void runScan(scanId, run).then((committed) => {
      if (
        subscribed &&
        committed &&
        navigation.isFocused() &&
        currentVoice.current?.isCurrent() &&
        getTransaction(scanId)?.isCurrent('navigation')
      )
        router.replace('/scan/result');
    });
    // Unmount removes the navigation subscriber, never a provider-owned job.
    return () => {
      subscribed = false;
    };
    // Only identity starts a job; captured fields are immutable for this scan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanId, runScan, getTransaction, navigation]);
  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.screen}>
        <GlassPanel style={styles.processingCard}>
          <Text style={[styles.eyebrow, { color: current.gold }]}>CURRENCY INTELLIGENCE</Text>
          {state.imageUri ? (
            <View style={styles.notePreview}>
              <Image
                source={{ uri: state.imageUri }}
                resizeMode="contain"
                style={styles.noteImage}
                accessibilityLabel="Captured currency note being analyzed"
              />
              <ScanFrame reducedMotion={settings.reducedMotion} style={styles.noteScanFrame} />
            </View>
          ) : null}
          <ProcessingRing reducedMotion={settings.reducedMotion} />
          <Text accessibilityRole="header" style={[styles.title, { color: current.text }]}>
            {processingMessage}
          </Text>
          <Text style={[styles.subtitle, { color: current.textMuted }]}>
            Processing the captured image securely.
          </Text>
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.status, { color: current.emerald }]}
          >
            {state.stage || 'Preparing image'}
          </Text>
        </GlassPanel>
        <RepeatInstruction voice={voice} />
      </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    paddingVertical: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  eyebrow: { fontSize: 12, fontWeight: '800', letterSpacing: 2.1 },
  processingCard: {
    width: '100%',
    maxWidth: 460,
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: 30,
  },
  notePreview: {
    width: '100%',
    aspectRatio: 1.55,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  noteImage: { width: '100%', height: '100%' },
  noteScanFrame: { left: '7%', top: '14%', width: '86%', height: '72%' },
  title: { fontSize: 28, fontWeight: '900', textAlign: 'center' },
  subtitle: {
    fontSize: 18,
    lineHeight: 27,
    textAlign: 'center',
    maxWidth: 320,
  },
  status: { fontSize: 15, fontWeight: '700', marginTop: spacing.sm },
});
