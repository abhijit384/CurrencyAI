import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AccessibilityInfo, AppState, Platform, Text, type View } from 'react-native';
import { useFocusEffect, useNavigation, usePathname } from 'expo-router';
import { useSettings } from '@/contexts/SettingsContext';
import { voiceGuidance } from './VoiceAssistantService';
import type { VoiceMessage, VoiceOwner } from './VoiceGuidanceManager';
import { localizeNarration } from '@/i18n/narration';
const codes = { en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN' };
const context = createContext({ active: true, screenReader: false, ready: false, route: '' });

export function VoiceGuidanceProvider({ children }: PropsWithChildren) {
  const { settings } = useSettings();
  const path = usePathname();
  const [active, setActive] = useState(
    AppState.currentState !== 'background' && AppState.currentState !== 'inactive',
  );
  const [screenReader, setReader] = useState(false);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    if (__DEV__)
      console.info('[CurrencyAI VoiceLifecycle]', { action: 'PROVIDER_ROUTE_SYNC', route: path });
    voiceGuidance.routeChanged(path);
  }, [path]);
  useLayoutEffect(() => {
    voiceGuidance.configure(settings.voiceGuidance, codes[settings.language], settings.speechRate);
  }, [settings.voiceGuidance, settings.language, settings.speechRate]);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isScreenReaderEnabled()
      .then((value) => {
        if (mounted) setReader(value);
      })
      .catch(() => {});
    const reader = AccessibilityInfo.addEventListener('screenReaderChanged', setReader);
    let windowFocused = true;
    const sync = () => {
      const value = AppState.currentState === 'active' && windowFocused;
      if (__DEV__)
        console.info('[CurrencyAI VoiceLifecycle]', {
          action: 'PROVIDER_ACTIVE_SYNC',
          active: value,
          appState: AppState.currentState,
          windowFocused,
        });
      voiceGuidance.setActive(value);
      setActive(value);
    };
    sync();
    const app = AppState.addEventListener('change', sync);
    const blur =
      Platform.OS === 'android'
        ? AppState.addEventListener('blur', () => {
            windowFocused = false;
            sync();
          })
        : null;
    const focus =
      Platform.OS === 'android'
        ? AppState.addEventListener('focus', () => {
            windowFocused = true;
            sync();
          })
        : null;
    // Descendant focus can arrive before this startup subscription/active sync is complete.
    void Promise.resolve().then(() => {
      if (!mounted) return;
      setReady(true);
      if (__DEV__) console.info('[CurrencyAI VoiceLifecycle]', { action: 'PROVIDER_READY' });
    });
    return () => {
      mounted = false;
      if (__DEV__) console.info('[CurrencyAI VoiceLifecycle]', { action: 'PROVIDER_CLEANUP' });
      reader.remove();
      app.remove();
      blur?.remove();
      focus?.remove();
      voiceGuidance.leaveCurrent();
    };
  }, []);
  return (
    <context.Provider value={{ active, screenReader, ready, route: path }}>
      {children}
    </context.Provider>
  );
}

/** A facade is bound to a specific focus generation, so captured async callbacks cannot acquire a newer owner. */
export function useScreenVoice(
  screen: string,
  introduction: string | null,
  scanId?: string,
  priority: VoiceMessage['priority'] = 'INFORMATION',
  enabled = true,
) {
  const { active, screenReader } = useContext(context);
  const { settings, hydrated } = useSettings();
  const route = usePathname();
  const navigation = useNavigation();
  const intro = useRef(introduction);
  useLayoutEffect(() => {
    intro.current = introduction;
  }, [introduction]);
  const [owner, setOwner] = useState<VoiceOwner | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!active || !hydrated || !enabled) return;
      const current = voiceGuidance.enter(screen, route, scanId);
      if (__DEV__ && screen === 'home')
        console.info('[CurrencyAI VoiceLifecycle]', {
          screen: 'HOME',
          action: 'OWNER_CREATED',
          focused: navigation.isFocused(),
          owner: current.id,
          route,
        });
      setOwner(current);
      if (intro.current) {
        const message: VoiceMessage = {
          key: 'INTRO',
          text: localizeNarration(intro.current, settings.language),
          category:
            screen === 'result'
              ? priority === 'CRITICAL'
                ? 'CRITICAL_WARNING'
                : 'DENOMINATION_RESULT'
              : screen === 'processing'
                ? 'PROCESSING'
                : 'SCREEN_INTRO',
          priority,
          once: true,
        };
        voiceGuidance.remember(current, message);
        if (settings.voiceGuidance) voiceGuidance.speak(current, message);
      }
      const remove = navigation.addListener('beforeRemove', () => {
        voiceGuidance.leave(current);
        voiceGuidance.leaveTransferred(current);
      });
      return () => {
        remove();
        if (__DEV__ && screen === 'home')
          console.info('[CurrencyAI VoiceLifecycle]', {
            screen: 'HOME',
            action: 'OWNER_RELEASED',
            focused: navigation.isFocused(),
            owner: current.id,
            route,
          });
        voiceGuidance.leave(current);
        voiceGuidance.leaveTransferred(current);
        setOwner(null);
      };
    }, [
      screen,
      route,
      scanId,
      active,
      hydrated,
      settings.voiceGuidance,
      settings.language,
      navigation,
      priority,
      enabled,
    ]),
  );
  return useMemo(
    () => ({
      owner,
      active: active && voiceGuidance.isCurrent(owner),
      screenReader,
      isCurrent: () => voiceGuidance.isCurrent(owner),
      speak: (
        key: string,
        text: string,
        category: VoiceMessage['category'] = 'INFORMATION',
        messagePriority: VoiceMessage['priority'] = 'INFORMATION',
        explicit = false,
      ) => voiceGuidance.speak(owner, { key, text: localizeNarration(text, settings.language), category, priority: messagePriority, explicit }),
      field: (key: string, text: string) => {
        voiceGuidance.cancel(owner);
        if (screenReader)
          voiceGuidance.remember(owner, {
            key,
            text: localizeNarration(text, settings.language),
            category: 'FORM_INSTRUCTION',
            priority: 'GUIDANCE',
          });
        else
          voiceGuidance.speak(owner, {
            key,
            text: localizeNarration(text, settings.language),
            category: 'FORM_INSTRUCTION',
            priority: 'GUIDANCE',
          });
      },
      attachScan: (scanId: string) => {
        const next = voiceGuidance.attachScan(owner, scanId);
        if (next) setOwner(next);
        return next;
      },
      previewRate: (rate: number) =>
        voiceGuidance.speak(owner, {
          key: 'SPEED_PREVIEW',
          text: localizeNarration('This is the selected speech speed.', settings.language),
          category: 'INFORMATION',
          priority: 'GUIDANCE',
          explicit: true,
          rate,
        }),
      error: (text: string) =>
        voiceGuidance.speak(owner, {
          key: 'ACTION_ERROR',
          text: localizeNarration(text, settings.language),
          category: 'FORM_ERROR',
          priority: 'CRITICAL',
        }),
      repeat: () => voiceGuidance.repeat(owner),
      stop: () => voiceGuidance.cancel(owner),
      leave: () => voiceGuidance.leave(owner),
      focus: (target: Text | View | null) => {
        if (target && screenReader && voiceGuidance.isCurrent(owner))
          AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
      },
    }),
    [owner, screenReader, active, settings.language],
  );
}
export function useVoiceEnvironment() {
  return useContext(context);
}
