import { router } from 'expo-router';
import { voiceGuidance } from './VoiceAssistantService';
// Stop at the user's navigation action, before an animation or destination render begins.
export const voiceRouter = {
  canGoBack: () => router.canGoBack(),
  push: (...args: Parameters<typeof router.push>) => {
    voiceGuidance.leaveCurrent();
    router.push(...args);
  },
  replace: (...args: Parameters<typeof router.replace>) => {
    voiceGuidance.leaveCurrent();
    router.replace(...args);
  },
  back: () => {
    voiceGuidance.leaveCurrent();
    router.back();
  },
};
