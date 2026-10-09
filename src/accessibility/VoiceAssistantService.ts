import * as Speech from 'expo-speech';
import { VoiceGuidanceManager } from './VoiceGuidanceManager';
import { pauseVoiceRecognition, resumeVoiceRecognition } from './voiceRecognitionControl';

const speechDriver = {
  stop: Speech.stop,
  speak: (text: string, options?: NonNullable<Parameters<typeof Speech.speak>[1]>) => {
    pauseVoiceRecognition('speech');
    const resume = () => resumeVoiceRecognition('speech');
    try {
      Speech.speak(text, {
        ...options,
        onDone: () => { options?.onDone?.(); resume(); },
        onStopped: () => { options?.onStopped?.(); resume(); },
        onError: (error) => { options?.onError?.(error); resume(); },
      });
    } catch (error) {
      resume();
      throw error;
    }
  },
};

// The only expo-speech entry point in the app. No ownerless speech API is exposed.
export const voiceGuidance = new VoiceGuidanceManager(speechDriver, (event) => {
  if (typeof __DEV__ !== 'undefined' && __DEV__) console.info('[CurrencyAI Voice]', event);
});
