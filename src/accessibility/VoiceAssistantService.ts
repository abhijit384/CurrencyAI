import * as Speech from 'expo-speech';
import { VoiceGuidanceManager, type SpeechDriver } from './VoiceGuidanceManager';

let readiness: Promise<boolean> | null = null;
/** Home keeps its intro pending until native initialization resolves, without submitting speech. */
export async function prepareHomeVoice(): Promise<boolean> {
  try {
    return (await Speech.getAvailableVoicesAsync()).length > 0;
  } catch {
    return false;
  }
}
const speechDriver: SpeechDriver = {
  stop: Speech.stop,
  speak: Speech.speak,
  ready: () => {
    if (!readiness)
      readiness = new Promise<boolean>((resolve) => {
        const timeout = setTimeout(() => resolve(false), 5000);
        try {
          void Speech.getAvailableVoicesAsync().then(
            (voices) => {
              clearTimeout(timeout);
              resolve(voices.length > 0);
            },
            () => {
              clearTimeout(timeout);
              resolve(false);
            },
          );
        } catch {
          clearTimeout(timeout);
          resolve(false);
        }
      }).then((ready) => {
        if (!ready) readiness = null;
        return ready;
      });
    return readiness;
  },
};

// The only expo-speech entry point in the app. No ownerless speech API is exposed.
export const voiceGuidance = new VoiceGuidanceManager(speechDriver, (event) => {
  if (typeof __DEV__ !== 'undefined' && __DEV__) console.info('[CurrencyAI Voice]', event);
});
