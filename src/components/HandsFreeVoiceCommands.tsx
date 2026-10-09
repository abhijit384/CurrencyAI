import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Platform, View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import type { Language } from '@/i18n/translations';
import { executeVoiceCommand } from '@/accessibility/voiceCommandRunner';
import { registerVoiceRecognitionController } from '@/accessibility/voiceRecognitionControl';
import { voiceGuidance } from '@/accessibility/VoiceAssistantService';
import { localizeNarration } from '@/i18n/narration';

const recognitionLanguage: Record<Language, string> = { en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN' };

export function HandsFreeVoiceCommands({ enabled, language }: { enabled: boolean; language: Language }) {
  const route = usePathname();
  const routeRef = useRef(route);
  const [status, setStatus] = useState('');

  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let running = false;
    let appActive = AppState.currentState === 'active';
    let consecutiveErrors = 0;
    let restartTimer: ReturnType<typeof setTimeout> | undefined;
    const pauseReasons = new Set<string>();
    let lastCommand = '';
    let lastCommandAt = 0;
    const canListen = () => !disposed && appActive && pauseReasons.size === 0;
    const startRecognition = () => {
      if (running || !canListen()) return;
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        setStatus('Hands-free voice commands are unavailable here. Use the Voice button to retry or use touch controls.');
        return;
      }
      try {
        ExpoSpeechRecognitionModule.start({
          lang: recognitionLanguage[language],
          continuous: true,
          interimResults: false,
          maxAlternatives: 1,
          contextualStrings: [
            'CurrencyAI', 'scan currency', 'capture note', 'analyze note', 'customer care',
            'history', 'profile', 'settings', 'करेंसी स्कैन करें', 'नोट की फोटो लें',
            'কারেন্সি স্ক্যান করুন', 'নোটের ছবি তুলুন',
          ],
        });
        running = true;
        setStatus('');
      } catch {
        running = false;
        setStatus('Hands-free listening could not start. Check microphone permission or use the Voice button.');
      }
    };
    const scheduleRestart = (delay = 450) => {
      if (restartTimer) clearTimeout(restartTimer);
      if (!canListen()) return;
      restartTimer = setTimeout(startRecognition, delay);
    };
    const pause = (reason: string, paused: boolean) => {
      if (paused) pauseReasons.add(reason);
      else pauseReasons.delete(reason);
      if (pauseReasons.size > 0) {
        if (restartTimer) clearTimeout(restartTimer);
        restartTimer = undefined;
        if (running) {
          running = false;
          try { ExpoSpeechRecognitionModule.stop(); } catch { /* native session already ended */ }
        }
      } else scheduleRestart(180);
    };
    const unregisterController = registerVoiceRecognitionController({ setPaused: pause });
    const startSubscription = ExpoSpeechRecognitionModule.addListener('start', () => {
      running = true;
      setStatus('');
    });
    const resultSubscription = ExpoSpeechRecognitionModule.addListener('result', (event) => {
      if (!canListen()) return;
      const result = event.results[0];
      if (!result?.transcript?.trim()) return;
      const transcript = result.transcript.trim();
      const command = executeVoiceCommand(transcript, routeRef.current);
      if (!command.handled) return;
      const now = Date.now();
      if (transcript.toLocaleLowerCase() === lastCommand && now - lastCommandAt < 1800) return;
      lastCommand = transcript.toLocaleLowerCase();
      lastCommandAt = now;
      consecutiveErrors = 0;
      pause('command', true);
      if (!transcript.toLocaleLowerCase().includes('read screen') && command.message)
        voiceGuidance.announceCurrent(localizeNarration(command.message, language), `voice-command-${now}`);
      AccessibilityInfo.announceForAccessibility(localizeNarration(command.message, language));
      setTimeout(() => pause('command', false), 500);
    });
    const errorSubscription = ExpoSpeechRecognitionModule.addListener('error', (event) => {
      running = false;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setStatus('Microphone or speech permission is off. Enable it in phone settings, then tap Voice to retry.');
        return;
      }
      if (event.error === 'aborted' || event.error === 'no-speech') return;
      consecutiveErrors += 1;
      if (consecutiveErrors >= 3) {
        setStatus('Hands-free listening paused after repeated speech-service errors. Tap Voice to retry.');
        return;
      }
      scheduleRestart(700 * consecutiveErrors);
    });
    const endSubscription = ExpoSpeechRecognitionModule.addListener('end', () => {
      running = false;
      scheduleRestart(450);
    });
    const appSubscription = AppState.addEventListener('change', (next) => {
      appActive = next === 'active';
      pause('background', !appActive);
    });

    void (async () => {
      try {
        let permission = await ExpoSpeechRecognitionModule.getPermissionsAsync();
        if (!permission.granted) permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (disposed) return;
        if (!permission.granted) {
          setStatus('Allow microphone and speech recognition permission to use hands-free voice commands.');
          return;
        }
        setStatus('');
        startRecognition();
      } catch {
        if (!disposed) setStatus('Microphone permission could not be checked. Use the Voice button to try again.');
      }
    })();

    return () => {
      disposed = true;
      if (restartTimer) clearTimeout(restartTimer);
      unregisterController();
      startSubscription.remove();
      resultSubscription.remove();
      errorSubscription.remove();
      endSubscription.remove();
      appSubscription.remove();
      if (running) {
        try { ExpoSpeechRecognitionModule.abort(); } catch { /* app is leaving the listener */ }
      }
    };
  }, [enabled, language]);

  if (!enabled || !status) return null;
  return (
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', top: Platform.OS === 'ios' ? 54 : 38, left: 12, right: 12, alignItems: 'center' }}>
      <Text accessibilityRole="alert" style={{ color: '#fff', backgroundColor: '#742F35', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, overflow: 'hidden', textAlign: 'center', fontSize: 13 }}>
        {status}
      </Text>
    </View>
  );
}
