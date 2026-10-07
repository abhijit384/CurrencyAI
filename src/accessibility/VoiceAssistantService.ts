import * as Speech from 'expo-speech';
import { VoiceGuidanceManager } from './VoiceGuidanceManager';

const speechDriver = {
  stop: Speech.stop,
  speak: Speech.speak,
};

// The only expo-speech entry point in the app. No ownerless speech API is exposed.
export const voiceGuidance = new VoiceGuidanceManager(speechDriver, (event) => {
  if (typeof __DEV__ !== 'undefined' && __DEV__) console.info('[CurrencyAI Voice]', event);
});
