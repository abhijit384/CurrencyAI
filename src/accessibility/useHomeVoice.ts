import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFocusEffect, useNavigation, usePathname } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useSettings } from '@/contexts/SettingsContext';
import { useScreenVoice, useVoiceEnvironment } from './VoiceGuidanceProvider';
import { prepareHomeVoice, voiceGuidance } from './VoiceAssistantService';
import { voiceStrings } from './voiceStrings';
import type { VoiceMessage } from './VoiceGuidanceManager';
import { greeting } from './greeting';
const greetedAccounts = new Set<string>();

const introduction: VoiceMessage = {
  key: 'INTRO',
  text: voiceStrings.home,
  category: 'SCREEN_INTRO',
  priority: 'INFORMATION',
  once: true,
};
type FocusSession = { current: boolean; narrated: boolean };

/** Home's startup gate; all speech/cancellation still belongs to the existing voice manager. */
export function useHomeVoice() {
  const { user, loading } = useAuth();
  const { settings, hydrated } = useSettings();
  const environment = useVoiceEnvironment();
  const route = usePathname();
  const navigation = useNavigation();
  const authenticated = Boolean(user);
  const eligible = !loading && authenticated && environment.ready && environment.route === route;
  const voice = useScreenVoice('home', null, undefined, 'INFORMATION', eligible);
  const session = useRef<FocusSession | null>(null);
  const [focusVersion, setFocusVersion] = useState(0);
  const latest = useRef({ eligible, enabled: settings.voiceGuidance });
  useLayoutEffect(() => {
    latest.current = { eligible, enabled: settings.voiceGuidance };
  }, [eligible, settings.voiceGuidance]);

  useFocusEffect(
    useCallback(() => {
      const current: FocusSession = { current: true, narrated: false };
      session.current = current;
      setFocusVersion((version) => version + 1);
      if (__DEV__)
        console.info('[CurrencyAI VoiceLifecycle]', {
          screen: 'HOME',
          focused: true,
          action: 'FOCUS',
        });
      return () => {
        current.current = false;
        if (__DEV__)
          console.info('[CurrencyAI VoiceLifecycle]', {
            screen: 'HOME',
            focused: false,
            action: 'BLUR',
          });
      };
    }, []),
  );

  useEffect(() => {
    let pending = true;
    const currentSession = session.current;
    const owner = voice.owner;
    const needsGreeting = Boolean(user && !greetedAccounts.has(user.id));
    const homeIntroduction = { ...introduction, text: needsGreeting ? `${greeting(user?.name)}. ${introduction.text}` : introduction.text };
    const log = (action: string, voiceReady: boolean) => {
      if (__DEV__)
        console.info('[CurrencyAI VoiceLifecycle]', {
          screen: 'HOME',
          focused: navigation.isFocused(),
          voiceReady,
          action,
          authHydrated: !loading,
          authenticated,
          route,
          providerReady: environment.ready,
          providerRoute: environment.route,
          owner: owner?.id,
        });
    };
    if (!currentSession?.current || !eligible || !hydrated || !voice.active || !owner) {
      if (currentSession?.current && !currentSession.narrated) log('HOME_INTRO_PENDING', false);
      return;
    }
    voiceGuidance.remember(owner, homeIntroduction);
    if (currentSession.narrated || !settings.voiceGuidance) return;
    log('HOME_INTRO_PENDING', false);
    void prepareHomeVoice().then((ready) => {
      if (
        !pending ||
        !currentSession.current ||
        currentSession.narrated ||
        !latest.current.eligible ||
        !latest.current.enabled ||
        !navigation.isFocused() ||
        !voiceGuidance.isCurrent(owner)
      ) {
        log('INTRO_DISCARDED', ready);
        return;
      }
      if (!ready) {
        log('VOICE_UNAVAILABLE', false);
        return;
      }
      log('INTRO_REQUESTED', true);
      voiceGuidance.speak(owner, {
        ...homeIntroduction,
        onDispatched: () => {
          if (currentSession.current && voiceGuidance.isCurrent(owner))
            currentSession.narrated = true;
          if (needsGreeting && user) greetedAccounts.add(user.id);
        },
      });
    });
    return () => {
      pending = false;
    };
  }, [
    focusVersion,
    eligible,
    hydrated,
    voice.owner,
    voice.active,
    settings.voiceGuidance,
    navigation,
    loading,
    authenticated,
    route,
    environment.ready,
    environment.route,
    user,
  ]);

  const silenceAutomaticIntro = () => {
    if (session.current) session.current.narrated = true;
  };
  return {
    ...voice,
    repeat: () => {
      silenceAutomaticIntro();
      voice.repeat();
    },
    stop: () => {
      silenceAutomaticIntro();
      voice.stop();
    },
  };
}
