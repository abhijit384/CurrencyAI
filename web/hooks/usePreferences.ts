'use client';
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { z } from 'zod';
const schema = z.object({
  voice: z.boolean(),
  reduceMotion: z.boolean(),
  contrast: z.boolean(),
  largeText: z.boolean(),
  largeInterface: z.boolean(),
});
export type Preferences = z.infer<typeof schema>;
export const defaults: Preferences = {
  voice: true,
  reduceMotion: false,
  contrast: false,
  largeText: false,
  largeInterface: false,
};
const initial = JSON.stringify(defaults);
const key = 'currencyai-accessibility';
const subscribe = (notify: () => void) => {
  window.addEventListener('storage', notify);
  window.addEventListener('currencyai-preferences', notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener('currencyai-preferences', notify);
  };
};
const snapshot = () => {
  try {
    return localStorage.getItem(key) ?? memory;
  } catch {
    return memory;
  }
};
export function parsePreferences(raw: string): Preferences {
  try {
    return schema.parse({ ...defaults, ...JSON.parse(raw) });
  } catch {
    return defaults;
  }
}
const hydrationSubscribe = () => () => {};
let memory = initial;
export function usePreferences() {
  const ready = useSyncExternalStore(
    hydrationSubscribe,
    () => true,
    () => false,
  );
  const raw = useSyncExternalStore(subscribe, snapshot, () => initial);
  const preferences = useMemo(() => parsePreferences(raw), [raw]);
  const update = useCallback(
    (patch: Partial<Preferences>) => {
      memory = JSON.stringify({ ...preferences, ...patch });
      try {
        localStorage.setItem(key, memory);
      } catch {
        /* Browser storage may be unavailable. */
      }
      window.dispatchEvent(new Event('currencyai-preferences'));
    },
    [preferences],
  );
  return { preferences, update, ready };
}
