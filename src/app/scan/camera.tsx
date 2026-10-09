import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import { voiceRouter as router } from '@/accessibility/voiceNavigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import { RepeatInstruction } from '@/accessibility/VoiceControls';
import { voiceGuidance } from '@/accessibility/VoiceAssistantService';
import { HandsFreeCountdown } from '@/accessibility/HandsFreeCountdown';
import { haptics } from '@/accessibility/haptics';
import { cameraVoiceCopy, type CameraVoiceState } from '@/accessibility/CameraVoiceStateMachine';
import { DepthButton, GlassPanel, ScanFrame, Screen } from '@/components/ui';
import { banknoteGuide, type Size } from '@/camera/GuideGeometry';
import { useScan } from '@/contexts/ScanContext';
import { useSettings } from '@/contexts/SettingsContext';
import { colors, palette, spacing } from '@/theme';
import { RECOGNITION_MODE } from '@/config/environment';
import { preloadCurrencyModel } from '@/ml/TFLiteCurrencyRecognitionModel';
import type { ScanTransaction } from '@/scan/ScanLifecycle';
import { ScanUploadButtons } from '@/components/ScanUploadButtons';
import { registerVoiceActionHandler } from '@/accessibility/voiceCommandActions';
import type { VoiceAction } from '@/accessibility/voiceCommands';

export default function CameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const captureInFlight = useRef(false);
  const analysisRequested = useRef(false);
  const capturingTransaction = useRef<ScanTransaction | null>(null);
  const mounted = useRef(true);
  const [preview, setPreview] = useState<Size | null>(null);
  const [pictureSize, setPictureSize] = useState<string>();
  const guide = preview ? banknoteGuide(preview) : null;
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const { state, beginScan, resetScan } = useScan();
  const { settings, t, theme } = useSettings();
  const current = palette(theme);
  const voice = useScreenVoice(
    'camera',
    state.imageUri
      ? 'A captured image is available. Choose Analyze to continue, or Retake to take another picture.'
      : permission?.granted
        ? state.firstSide
          ? voiceStrings.otherSide
          : voiceStrings.camera
        : voiceStrings.cameraPermission,
  );
  const [cameraReady, setCameraReady] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [guidanceState, setGuidanceState] = useState<CameraVoiceState>('SEARCHING_FOR_NOTE');
  const [countdownController] = useState(() => new HandsFreeCountdown());
  const pendingVoiceAction = useRef<VoiceAction | null>(null);
  const voiceActionHandler = useRef<(action: VoiceAction) => string | null>(() => null);
  useFocusEffect(useCallback(() => registerVoiceActionHandler((action) => voiceActionHandler.current(action)), []));
  useEffect(() => {
    preloadCurrencyModel();
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (captureInFlight.current) capturingTransaction.current?.retire();
    };
  }, []);
  const permissionState = useRef(permission?.granted);
  useEffect(() => {
    if (permission?.granted && !permissionState.current && voice.active)
      voice.speak(
        'CAMERA_READY',
        state.firstSide ? voiceStrings.otherSide : voiceStrings.camera,
        'CAMERA_GUIDANCE',
        'GUIDANCE',
      );
    permissionState.current = permission?.granted;
  }, [permission?.granted, state.firstSide, voice]);
  useEffect(() => () => countdownController.cancel(), [voice, countdownController]);
  useEffect(
    () => () => {
      setCountdown(null);
      setCameraReady(false);
    },
    [voice.active],
  );
  useEffect(() => {
    if (!permission?.granted || !cameraReady || !pendingVoiceAction.current) return;
    const action = pendingVoiceAction.current;
    pendingVoiceAction.current = null;
    const timer = setTimeout(() => {
      const message = voiceActionHandler.current(action);
      if (message) voiceGuidance.announceCurrent(message, `deferred-voice-command-${Date.now()}`);
    }, 120);
    return () => clearTimeout(timer);
  }, [permission?.granted, cameraReady]);

  function handleVoiceAction(action: VoiceAction): string | null {
    if (action === 'allow-camera') {
      if (permission?.granted) return 'Camera permission is already enabled.';
      if (!permission?.canAskAgain) {
        void Linking.openSettings();
        return 'Opening phone settings. Enable camera permission for CurrencyAI.';
      }
      void requestPermission();
      return 'Requesting camera permission.';
    }
    if (!permission) {
      pendingVoiceAction.current = action;
      return 'Checking camera permission. I will continue when the camera is ready.';
    }
    if (!permission.granted) {
      if (!permission.canAskAgain) return 'Camera permission is blocked. Open phone settings and allow camera access.';
      pendingVoiceAction.current = action;
      void requestPermission().then((result) => {
        if (!result.granted) pendingVoiceAction.current = null;
      });
      return 'Requesting camera permission. I will continue after you allow it.';
    }
    if (!cameraReady && ['capture', 'hands-free-capture', 'analyze'].includes(action)) {
      pendingVoiceAction.current = action;
      return 'The camera is starting. I will continue your command when it is ready.';
    }
    if (action === 'capture') {
      if (state.imageUri) return 'A photo is already captured. Say analyze note or retake photo.';
      if (!cameraReady) return 'The camera is still starting. Wait until camera ready, then say capture.';
      void capture();
      return 'Capturing the note.';
    }
    if (action === 'hands-free-capture') {
      if (state.imageUri) return 'A photo is already captured. Say analyze note or retake photo.';
      if (!cameraReady) return 'The camera is still starting. Wait until camera ready.';
      startCountdown();
      return 'Starting the five second capture countdown.';
    }
    if (action === 'cancel-countdown') {
      if (countdown === null) return 'There is no capture countdown to cancel.';
      countdownController.cancel();
      setCountdown(null);
      setGuidanceState('SEARCHING_FOR_NOTE');
      voice.speak('COUNTDOWN_CANCELLED', 'Countdown cancelled.', 'CAMERA_GUIDANCE', 'GUIDANCE', true);
      return 'Countdown cancelled.';
    }
    if (action === 'analyze') {
      if (!state.imageUri) {
        if (!cameraReady) return 'The camera is still starting. Wait until camera ready.';
        void capture();
        return 'Capturing the note before analysis.';
      }
      if (analysisRequested.current) return 'Analysis is already starting.';
      analysisRequested.current = true;
      router.replace('/scan/processing');
      return 'Analyzing the captured note.';
    }
    if (action === 'retake') {
      if (!state.imageUri) return 'There is no captured photo to retake. Say capture to take a photo.';
      voice.leave();
      resetScan(true);
      router.replace('/scan/camera');
      return 'Ready to take another photo.';
    }
    if (action === 'toggle-flash') {
      if (!cameraReady) return 'The camera is not ready yet.';
      setTorch((value) => !value);
      return 'Changing the camera flash setting.';
    }
    return null;
  }
  voiceActionHandler.current = handleVoiceAction;

  if (!permission)
    return (
      <Screen>
        <Text style={styles.message}>{t('checkingCamera')}</Text>
      </Screen>
    );
  if (!permission.granted)
    return (
      <Screen style={styles.center}>
        <Text accessibilityRole="alert" style={styles.message}>
          {t('cameraRequired')}
        </Text>
        <DepthButton
          accessibilityLabel={
            permission.canAskAgain ? 'Allow camera access' : 'Open phone settings for camera access'
          }
          onPress={() =>
            permission.canAskAgain ? void requestPermission() : void Linking.openSettings()
          }
        >
          {permission.canAskAgain ? t('allowCamera') : 'Open phone settings'}
        </DepthButton>
        <RepeatInstruction voice={voice} />
        <ScanUploadButtons />
      </Screen>
    );
  async function capture() {
    if (
      !voice.isCurrent() ||
      !camera.current ||
      !cameraReady ||
      captureInFlight.current ||
      !preview ||
      !guide
    )
      return;
    countdownController.cancel();
    setCountdown(null);
    const geometry = {
      preview: { ...preview },
      guide: { ...guide },
      fit: Platform.OS === 'android' ? ('contain' as const) : ('cover' as const),
      mirrored: false,
    };
    captureInFlight.current = true;
    const transaction = beginScan(Boolean(state.firstSide));
    const captureOwner = voice.attachScan(transaction.scanId);
    setGuidanceState('CAPTURING');
    voiceGuidance.speak(captureOwner, {
      key: 'CAPTURING',
      text: cameraVoiceCopy.CAPTURING,
      category: 'CAMERA_GUIDANCE',
      priority: 'GUIDANCE',
    });
    capturingTransaction.current = transaction;
    setBusy(true);
    try {
      const photo = await transaction.work('capture', async () => {
        const captured = await camera.current!.takePictureAsync({
          quality: 0.95,
          base64: RECOGNITION_MODE === 'backend',
          // SDK 57 Android keeps RAW pixels when exif:true. Force physical pixel rotation.
          exif: false,
          skipProcessing: false,
          shutterSound: false,
        });
        if (captured?.uri) transaction.own(captured.uri);
        return captured;
      });
      if (photo) {
        if (__DEV__)
          console.info('[CurrencyAI Capture]', {
            scanId: transaction.scanId,
            uriScheme: photo.uri.split(':', 1)[0] || 'unknown',
            width: photo.width,
            height: photo.height,
            mimeType: 'image/jpeg',
            base64Present: Boolean(photo.base64),
            estimatedImageBytes: photo.base64 ? Math.floor((photo.base64.length * 3) / 4) : 0,
          });
        analysisRequested.current = false;
        transaction.update({
          imageUri: photo.uri,
          imageBase64: photo.base64 ?? null,
          imageWidth: photo.width,
          imageHeight: photo.height,
          geometry,
        });
        if (!voiceGuidance.isCurrent(captureOwner)) return;
        void haptics.confirm(settings.haptics);
        // Accessibility integration: remove the extra preview/Analyze action from the primary flow.
        analysisRequested.current = true;
        setGuidanceState('PROCESSING');
        router.replace('/scan/processing');
      }
    } catch (error) {
      if (!transaction.isCurrent('capture-error')) return;
      transaction.update({ phase: 'FAILED' });
      transaction.printTimeline('CAPTURE_FAILED');
      if (__DEV__)
        console.error('[CurrencyAI Capture] capture-failed', { scanId: transaction.scanId }, error);
      voiceGuidance.speak(captureOwner, {
        key: 'CAPTURE_ERROR',
        text: 'The image could not be captured. Please try again.',
        category: 'FORM_ERROR',
        priority: 'CRITICAL',
      });
      setGuidanceState('SEARCHING_FOR_NOTE');
    } finally {
      captureInFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function startCountdown() {
    if (!voice.isCurrent() || !cameraReady || captureInFlight.current) return;
    setCountdown(5);
    setGuidanceState('COUNTDOWN');
    voice.speak('COUNTDOWN', voiceStrings.countdown, 'CAMERA_GUIDANCE', 'GUIDANCE', true);
    countdownController.start({
      isCurrent: voice.isCurrent,
      onTick: (remaining) => {
        setCountdown(remaining);
        if (remaining < 5) void haptics.detected(settings.haptics);
      },
      onCapture: () => {
        void capture();
      },
    });
  }
  if (state.imageUri)
    return (
      <Screen>
        <Image
          accessibilityLabel={t('capturedPreview')}
          resizeMode="contain"
          source={{ uri: state.imageUri }}
          style={styles.preview}
        />
        <View style={styles.row}>
          <DepthButton
            style={styles.flex}
            onPress={() => {
              voice.leave();
              resetScan(true);
              router.replace('/scan/camera');
            }}
          >
            {t('retake')}
          </DepthButton>
          <DepthButton
            style={styles.flex}
            onPress={() => {
              if (analysisRequested.current) return;
              analysisRequested.current = true;
              router.replace('/scan/processing');
            }}
          >
            {t('analyze')}
          </DepthButton>
        </View>
      </Screen>
    );
  return (
    <View style={styles.container}>
      <View
        style={styles.cameraStage}
        onLayout={({ nativeEvent }) =>
          setPreview({ width: nativeEvent.layout.width, height: nativeEvent.layout.height })
        }
      >
        {voice.active ? (
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing="back"
            ratio="4:3"
            pictureSize={pictureSize}
            onCameraReady={async () => {
              setCameraReady(true);
              const sizes = await camera.current?.getAvailablePictureSizesAsync();
              const matching = sizes?.filter((size) => {
                const [w, h] = size.split('x').map(Number);
                return w && h && Math.abs(Math.max(w, h) / Math.min(w, h) - 4 / 3) < 0.02;
              });
              matching?.sort((a, b) => {
                const area = (s: string) =>
                  s
                    .split('x')
                    .map(Number)
                    .reduce((x, y) => x * y, 1);
                return area(b) - area(a);
              });
              if (voice.isCurrent() && matching?.[0]) setPictureSize(matching[0]);
            }}
            onMountError={() => {
              setCameraReady(false);
              voice.error('The camera could not start. Go back and open the scanner again.');
            }}
            animateShutter={!settings.reducedMotion}
            enableTorch={torch}
            mode="picture"
          />
        ) : null}
        {guide ? (
          <ScanFrame
            reducedMotion={settings.reducedMotion}
            style={{ left: guide.x, top: guide.y, width: guide.width, height: guide.height }}
          />
        ) : null}
        <View style={styles.guidance}>
          <Text style={styles.guidanceText}>
            {busy
              ? t('takingPicture')
              : countdown !== null
                ? `Capture in ${countdown} seconds. Hold steady.`
                : cameraVoiceCopy[guidanceState]}
          </Text>
        </View>
      </View>
      <ScrollView
        style={styles.controls}
        contentContainerStyle={styles.controlsContent}
        showsVerticalScrollIndicator
      >
        <GlassPanel
          style={[
            styles.controlPanel,
            {
              backgroundColor: theme === 'light' ? 'rgba(255,255,255,0.84)' : 'rgba(13,26,20,0.82)',
            },
          ]}
        >
          <Text style={[styles.controlsHeading, { color: current.text }]}>
            Position one note inside the guide
          </Text>
          <View style={styles.toolbar}>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel={t('toggleFlash')}
              accessibilityState={{ checked: torch }}
              onPress={() => setTorch((v) => !v)}
              style={[
                styles.control,
                {
                  borderColor: current.border,
                  backgroundColor: torch
                    ? 'rgba(48,217,139,0.18)'
                    : theme === 'light'
                      ? 'rgba(15,40,28,0.04)'
                      : 'rgba(255,255,255,0.06)',
                },
              ]}
            >
              <Text style={[styles.controlText, { color: current.text }]}>
                {torch ? t('flashOn') : t('flashOff')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                settings.autoCapture ? 'Start hands-free capture' : 'Capture currency note'
              }
              accessibilityHint={
                settings.autoCapture
                  ? 'Waits five seconds, then captures and analyzes the note automatically'
                  : t('manualCaptureHint')
              }
              accessibilityState={{ disabled: busy || !cameraReady || countdown !== null, busy }}
              disabled={busy || !cameraReady || countdown !== null}
              onPress={() => (settings.autoCapture ? startCountdown() : void capture())}
              style={[
                styles.shutterControl,
                { borderColor: current.border },
                (busy || !cameraReady) && { opacity: 0.55 },
              ]}
            >
              <View style={styles.capture}>
                <View style={[styles.captureInner, { backgroundColor: current.emerald }]} />
              </View>
              <Text style={[styles.shutterLabel, { color: current.text }]}>
                {settings.autoCapture ? 'Timer' : 'Capture'}
              </Text>
            </Pressable>
          </View>
          {settings.autoCapture ? (
            <DepthButton
              disabled={busy || !cameraReady}
              accessibilityLabel="Capture currency note"
              accessibilityHint={t('manualCaptureHint')}
              onPress={() => void capture()}
            >
              Capture currency note
            </DepthButton>
          ) : (
            <DepthButton
              disabled={busy || !cameraReady || countdown !== null}
              accessibilityHint="Waits five seconds, then captures and analyzes the note automatically"
              onPress={startCountdown}
            >
              Start hands-free capture
            </DepthButton>
          )}
          {countdown !== null ? (
            <DepthButton
              onPress={() => {
                countdownController.cancel();
                setCountdown(null);
                setGuidanceState('SEARCHING_FOR_NOTE');
                voice.speak(
                  'COUNTDOWN_CANCELLED',
                  'Countdown cancelled. Hold one note in front of the camera. Start hands-free capture when you are ready.',
                  'CAMERA_GUIDANCE',
                  'GUIDANCE',
                  true,
                );
              }}
            >
              Cancel countdown
            </DepthButton>
          ) : null}
          <RepeatInstruction voice={voice} />
          <ScanUploadButtons />
        </GlassPanel>
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#050A08', paddingHorizontal: 12, paddingTop: 8 },
  cameraStage: {
    flex: 1,
    minHeight: 240,
    backgroundColor: '#000',
    overflow: 'hidden',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  center: { justifyContent: 'center', gap: spacing.lg },
  message: { color: colors.text, fontSize: 20, textAlign: 'center' },
  preview: { flex: 1, borderRadius: 20, backgroundColor: '#000' },
  row: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  flex: { flex: 1 },
  guidance: {
    position: 'absolute',
    top: 16,
    left: 24,
    right: 24,
    backgroundColor: 'rgba(0,0,0,0.72)',
    borderRadius: 16,
    padding: 14,
  },
  guidanceText: { color: '#fff', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  controls: {
    flexGrow: 0,
    flexShrink: 1,
    maxHeight: '42%',
    backgroundColor: 'transparent',
    marginTop: 10,
    borderRadius: 26,
  },
  controlsContent: {
    paddingBottom: 12,
  },
  controlPanel: { width: '100%', gap: 10, padding: 14, borderRadius: 24 },
  controlsHeading: { fontSize: 13, fontWeight: '700', letterSpacing: 0.2, marginBottom: 2 },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  control: {
    flex: 1,
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  controlText: { color: '#fff', fontWeight: '700', textAlign: 'center' },
  shutterControl: {
    width: 94,
    minHeight: 94,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  shutterLabel: { fontSize: 12, fontWeight: '700' },
  capture: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureInner: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.emerald },
});
