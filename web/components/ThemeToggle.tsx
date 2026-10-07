'use client';
import { useSyncExternalStore } from 'react';
import { THEME_KEY } from '@/lib/theme';
const subscribe = (notify: () => void) => {
  window.addEventListener('currencyai-theme', notify);
  window.addEventListener('storage', notify);
  return () => { window.removeEventListener('currencyai-theme', notify); window.removeEventListener('storage', notify); };
};
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme ?? 'dark', () => 'dark');
  return <button className="button small ghost theme-toggle" aria-label="Toggle light and dark mode" aria-pressed={theme === 'light'} onClick={() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch { /* Theme still works without storage. */ }
    window.dispatchEvent(new Event('currencyai-theme'));
  }}>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>;
}
