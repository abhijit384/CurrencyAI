'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '@/services/api';
import type { User } from '@/lib/contracts';
import { usePreferences } from '@/hooks/usePreferences';
import { WebVoiceGuidanceProvider } from './WebVoiceGuidanceProvider';
const Context = createContext<{
  user: User | null;
  loading: boolean;
  refresh: () => Promise<void>;
}>({ user: null, loading: true, refresh: async () => {} });
export const useAuth = () => useContext(Context);
export function Providers({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const { preferences } = usePreferences();
  const refresh = useCallback(async () => {
    try {
      const data = await api.me();
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    api
      .me(controller.signal)
      .then((data) => setUser(data.user))
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.motion = preferences.reduceMotion ? 'reduce' : 'system';
    el.dataset.contrast = preferences.contrast ? 'high' : 'normal';
    el.dataset.text = preferences.largeText ? 'large' : 'normal';
    el.dataset.interface = preferences.largeInterface ? 'large' : 'normal';
  }, [preferences]);
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  return (
    <Context value={{ user, loading, refresh }}>
      <WebVoiceGuidanceProvider user={user} authReady={!loading}>{children}</WebVoiceGuidanceProvider>
    </Context>
  );
}
