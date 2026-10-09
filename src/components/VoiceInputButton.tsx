import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSettings } from '@/contexts/SettingsContext';
import { palette } from '@/theme';

type Props = {
  label: string;
  accessibilityLabel?: string;
  compact?: boolean;
  onTranscript: (transcript: string) => string | void;
};

export function VoiceInputButton({ label, accessibilityLabel, compact = false, onTranscript }: Props) {
  const { theme } = useSettings();
  const current = palette(theme);
  const [listening, setListening] = useState(false);
  const [status, setStatus] = useState('Voice input is ready.');
  const callback = useRef(onTranscript);
  const finalReceived = useRef(false);
  const errorReceived = useRef(false);
  const listeningRef = useRef(false);

  useEffect(() => {
    callback.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    const start = ExpoSpeechRecognitionModule.addListener('start', () => {
      finalReceived.current = false;
      errorReceived.current = false;
      listeningRef.current = true;
      setListening(true);
      setStatus('Listening. Speak now.');
    });
    const result = ExpoSpeechRecognitionModule.addListener('result', (event) => {
      const transcript = event.results[0]?.transcript?.trim();
      if (!transcript) return;
      if (!event.isFinal) {
        setStatus(`Hearing: ${transcript}`);
        return;
      }
      finalReceived.current = true;
      const response = callback.current(transcript);
      setStatus(response || 'Voice input added. Review it before continuing.');
      listeningRef.current = false;
      setListening(false);
    });
    const error = ExpoSpeechRecognitionModule.addListener('error', (event) => {
      errorReceived.current = true;
      listeningRef.current = false;
      setListening(false);
      if (event.error === 'not-allowed') {
        setStatus('Microphone access was not allowed. Enable it in device settings to use voice input.');
      } else if (event.error === 'service-not-allowed' || event.error === 'language-not-supported') {
        setStatus('Speech recognition is unavailable. You can type instead.');
      } else if (event.error !== 'aborted') {
        setStatus('Voice input did not finish. Tap to try again or type instead.');
      }
    });
    const end = ExpoSpeechRecognitionModule.addListener('end', () => {
      listeningRef.current = false;
      setListening(false);
      if (!finalReceived.current && !errorReceived.current) setStatus('No speech was detected. Tap to try again or type instead.');
    });
    return () => {
      start.remove();
      result.remove();
      error.remove();
      end.remove();
      if (listeningRef.current) ExpoSpeechRecognitionModule.abort();
    };
  }, []);

  const toggle = async () => {
    if (listening) {
      ExpoSpeechRecognitionModule.stop();
      return;
    }
    try {
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        setStatus('Speech recognition is unavailable. You can type instead.');
        return;
      }
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        setStatus('Allow microphone and speech recognition access to use voice input.');
        return;
      }
      ExpoSpeechRecognitionModule.start({
        lang: 'en-IN',
        interimResults: true,
        maxAlternatives: 1,
        contextualStrings: ['CurrencyAI', 'scan currency', 'customer care', 'history', 'profile', 'settings'],
      });
    } catch {
      setListening(false);
      setStatus('Voice input could not start. You can type instead.');
    }
  };

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={listening ? 'Stop voice input' : accessibilityLabel ?? label}
        accessibilityHint="Speech is transcribed by the device speech service. Review the words before sending or opening a page."
        accessibilityState={{ selected: listening }}
        onPress={() => void toggle()}
        style={({ pressed }) => [styles.button, compact && styles.compactButton, { backgroundColor: theme === 'light' ? '#E8F4EF' : '#123027', borderColor: current.border }, pressed && styles.pressed, listening && { borderColor: current.emerald }]}
      >
        <Text style={[styles.buttonText, { color: current.text }]}>{listening ? 'Stop listening' : `🎙 ${label}`}</Text>
      </Pressable>
      <Text accessibilityLiveRegion="polite" style={[styles.status, compact && styles.visuallyHidden, { color: current.textMuted }]}>{status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 4, alignSelf: 'flex-start', maxWidth: '100%' },
  button: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 9 },
  buttonText: { fontSize: 14, fontWeight: '800' },
  compactButton: { minHeight: 40, paddingHorizontal: 10, paddingVertical: 6 },
  status: { fontSize: 12, lineHeight: 17, flexShrink: 1 },
  visuallyHidden: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' },
  pressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
});
