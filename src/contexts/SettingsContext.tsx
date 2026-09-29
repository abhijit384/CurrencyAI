import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import type { Language, TranslationKey } from '@/i18n/translations';
import { translations } from '@/i18n/translations';

export interface AppSettings { voiceGuidance: boolean; speechRate: number; haptics: boolean; highContrast: boolean; largeText: boolean; extraLargeControls: boolean; reducedMotion: boolean; autoCapture: boolean; autoReadResults: boolean; language: Language; }
const initial: AppSettings = { voiceGuidance: true, speechRate: 0.9, haptics: true, highContrast: false, largeText: true, extraLargeControls: true, reducedMotion: false, autoCapture: false, autoReadResults: true, language: 'en' };

const SettingsContext = createContext<{ settings: AppSettings; update: (value: Partial<AppSettings>) => void; t: (key: TranslationKey) => string }>({ settings: initial, update: () => undefined, t: (key) => translations.en[key] });

export function SettingsProvider({ children }: PropsWithChildren) {
  const [settings, setSettings] = useState(initial);
  useEffect(() => { AsyncStorage.getItem('currencyai.settings').then((value) => value && setSettings({ ...initial, ...JSON.parse(value) })).catch(() => undefined); }, []);
  const update = (value: Partial<AppSettings>) => setSettings((current) => { const next = { ...current, ...value }; void AsyncStorage.setItem('currencyai.settings', JSON.stringify(next)); return next; });
  const context = useMemo(() => ({ settings, update, t: (key: TranslationKey) => translations[settings.language][key] }), [settings]);
  return <SettingsContext.Provider value={context}>{children}</SettingsContext.Provider>;
}
export const useSettings = () => useContext(SettingsContext);
