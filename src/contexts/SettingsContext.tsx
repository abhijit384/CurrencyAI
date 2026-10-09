import { AccessibilityInfo, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import type { Language, TranslationKey } from '@/i18n/translations';
import { translations } from '@/i18n/translations';
import { restoreVoicePreference, type VoiceConsent } from '@/accessibility/voiceConsent';

export interface AppSettings {
  themeMode: 'system' | 'light' | 'dark';
  voiceGuidance: boolean;
  voiceConsent: VoiceConsent;
  speechRate: number;
  haptics: boolean;
  highContrast: boolean;
  largeText: boolean;
  extraLargeControls: boolean;
  reducedMotion: boolean;
  autoCapture: boolean;
  autoReadResults: boolean;
  language: Language;
}
const initial: AppSettings = {
  themeMode: 'system',
  voiceGuidance: false,
  voiceConsent: 'pending',
  speechRate: 0.9,
  haptics: true,
  highContrast: false,
  largeText: true,
  extraLargeControls: true,
  reducedMotion: false,
  autoCapture: false,
  autoReadResults: true,
  language: 'en',
};

const SettingsContext = createContext<{
  settings: AppSettings;
  theme: 'light' | 'dark';
  hydrated: boolean;
  update: (value: Partial<AppSettings>) => void;
  t: (key: TranslationKey) => string;
}>({
  settings: initial,
  theme: 'dark',
  hydrated: false,
  update: () => undefined,
  t: (key) => translations.en[key],
});

export function SettingsProvider({ children }: PropsWithChildren) {
  const systemColorScheme = useColorScheme();
  const [settings, setSettings] = useState(initial);
  const [hydrated, setHydrated] = useState(false);
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem('currencyai.settings')
      .then((value) => {
        if (!value) return;
        const stored = JSON.parse(value);
        setSettings({ ...initial, ...stored, ...restoreVoicePreference(stored) });
      })
      .catch(() => undefined)
      .finally(() => setHydrated(true));
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(setSystemReducedMotion)
      .catch(() => {});
    const motion = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setSystemReducedMotion,
    );
    return () => motion.remove();
  }, []);
  const update = (value: Partial<AppSettings>) =>
    setSettings((current) => {
      const consent = 'voiceConsent' in value
        ? {}
        : 'voiceGuidance' in value
          ? { voiceConsent: value.voiceGuidance ? 'enabled' as const : 'disabled' as const }
          : {};
      const next = { ...current, ...value, ...consent };
      void AsyncStorage.setItem('currencyai.settings', JSON.stringify(next)).catch(() => {
        if (__DEV__) console.warn('[CurrencyAI Accessibility] SETTINGS_SAVE_FAILED');
      });
      return next;
    });
  const context = useMemo(
    () => ({
      settings: { ...settings, reducedMotion: settings.reducedMotion || systemReducedMotion },
      theme: settings.themeMode === 'system' ? (systemColorScheme === 'light' ? 'light' : 'dark') : settings.themeMode,
      hydrated,
      update,
      t: (key: TranslationKey) => translations[settings.language][key],
    }),
    [settings, hydrated, systemReducedMotion, systemColorScheme],
  );
  return <SettingsContext.Provider value={context}>{children}</SettingsContext.Provider>;
}
export const useSettings = () => useContext(SettingsContext);
