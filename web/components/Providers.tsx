'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '@/services/api';
import type { User } from '@/lib/contracts';
import { missingProfileFields } from '@/lib/profileCompletion';
import { usePreferences } from '@/hooks/usePreferences';
import { WebVoiceGuidanceProvider } from './WebVoiceGuidanceProvider';
import { WebsiteLanguageBridge } from './WebsiteLanguageBridge';
const Context = createContext<{
  user: User | null;
  loading: boolean;
  refresh: () => Promise<User | null>;
}>({ user: null, loading: true, refresh: async () => null });
const privateRoutes = new Set([
  '/dashboard',
  '/scan',
  '/history',
  '/profile',
  '/settings',
  '/settings/accessibility',
  '/customer-care',
]);
export const useAuth = () => useContext(Context);
export function Providers({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const { preferences } = usePreferences();
  const refresh = useCallback(async () => {
    try {
      const data = await api.me();
      setUser(data.user);
      return data.user;
    } catch {
      setUser(null);
      return null;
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
      <WebsiteLanguageBridge />
      <WebVoiceGuidanceProvider user={user} authReady={!loading}>
        <ProfileCompletionGate>{children}</ProfileCompletionGate>
      </WebVoiceGuidanceProvider>
    </Context>
  );
}

function ProfileCompletionGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const missing = missingProfileFields(user);
  const missingProfileKey = missing.join(',');
  const hasMissingProfileFields = missingProfileKey.length > 0;
  useEffect(() => {
    if (loading || !user) return;
    if (hasMissingProfileFields && pathname !== '/complete-profile') {
      const returnTo = privateRoutes.has(pathname) ? pathname : '/dashboard';
      const query = new URLSearchParams({ fields: missingProfileKey, returnTo });
      router.replace('/complete-profile?' + query.toString());
    }
  }, [loading, user, pathname, router, hasMissingProfileFields, missingProfileKey]);
  if (loading && (pathname === '/complete-profile' || privateRoutes.has(pathname)))
    return <div className="content-page page-width" aria-live="polite">Loading your secure profile…</div>;
  if (user && hasMissingProfileFields && pathname !== '/complete-profile')
    return <div className="content-page page-width" aria-live="polite">Your profile needs one more step before CurrencyAI opens…</div>;
  return children;
}
