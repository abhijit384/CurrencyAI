'use client';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname } from 'next/navigation';
import { usePreferences } from '@/hooks/usePreferences';
import { WebVoiceManager, type VoiceStatus } from '@/lib/speech';
import { greeting } from '@/lib/greeting';
import type { User } from '@/lib/contracts';
type VoiceContext = {
  isEnabled: boolean;
  voiceReady: boolean;
  setEnabled: (value: boolean) => void;
  speak: (text: string, key: string, manual?: boolean) => void;
  cancel: () => void;
  announceScreen: (route: string) => void;
  announceStep: (text: string, key: string) => void;
  unlockVoice: () => void;
};
const Context = createContext<VoiceContext | null>(null);
export function useWebVoice() {
  const voice = useContext(Context);
  if (!voice) throw new Error('Web voice provider is missing.');
  return voice;
}
export function WebVoiceGuidanceProvider({ children, user, authReady = true }: { children: React.ReactNode; user?: User | null; authReady?: boolean }) {
  const route = usePathname();
  const { preferences, update, ready } = usePreferences();
  const [status, setStatus] = useState<VoiceStatus>('starting');
  const [manager] = useState(() => new WebVoiceManager(setStatus));
  const routeRef = useRef(route);
  const consentButton = useRef<HTMLButtonElement>(null);
  const consentPending = Boolean(ready && authReady && user && preferences.voiceConsent === 'pending');
  useLayoutEffect(() => {
    routeRef.current = route;
    if (!ready || !authReady) return;
    manager.setEnabled(preferences.voice);
    manager.setGreeting(user ? { id: user.id, text: greeting(user.name) } : null);
    manager.announceScreen(route);
  }, [manager, route, preferences.voice, ready, authReady, user]);
  useEffect(() => {
    const interact = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
      // A link gesture owns the destination guidance before React commits navigation.
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (
        anchor instanceof HTMLAnchorElement &&
        !anchor.download &&
        !anchor.target &&
        !(
          event instanceof MouseEvent &&
          (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        )
      ) {
        const next = new URL(anchor.href, window.location.href);
        if (next.origin === location.origin && next.pathname !== routeRef.current) {
          manager.announceScreen(next.pathname);
        }
      }
      manager.unlockVoice();
    };
    document.addEventListener('click', interact, true);
    document.addEventListener('keydown', interact, true);
    const back = () => manager.cancel();
    window.addEventListener('popstate', back);
    return () => {
      document.removeEventListener('click', interact, true);
      document.removeEventListener('keydown', interact, true);
      window.removeEventListener('popstate', back);
      manager.cancel();
    };
  }, [manager]);
  useEffect(() => {
    if (consentPending) consentButton.current?.focus();
  }, [consentPending]);
  const setEnabled = useCallback(
    (value: boolean) => {
      manager.setEnabled(value);
      update({ voice: value, voiceConsent: value ? 'enabled' : 'disabled' });
      if (value) manager.unlockVoice();
    },
    [manager, update],
  );
  const value = useMemo<VoiceContext>(
    () => ({
      isEnabled: preferences.voice,
      voiceReady: status === 'ready',
      setEnabled,
      speak: (text, key, manual) => manager.speak(text, key, manual, route),
      cancel: () => manager.cancel(route),
      announceScreen: (path) => manager.announceScreen(path),
      announceStep: (text, key) => manager.announceStep(text, key, route),
      unlockVoice: () => manager.unlockVoice(),
    }),
    [manager, preferences.voice, status, setEnabled, route],
  );
  return (
    <Context value={value}>
      {children}
      {ready && preferences.voice && status === 'awaiting-interaction' && (
        <div className="voice-notice" role="status">
          <button type="button" onClick={() => manager.unlockVoice()}>
            Voice guidance is on. Tap once to enable audio guidance in this browser.
          </button>
        </div>
      )}
      {ready && preferences.voice && status === 'unavailable' && (
        <p className="voice-notice" role="status">
          Voice guidance is unavailable in this browser. All controls remain usable.
        </p>
      )}
      {consentPending && (
        <div className="voice-consent-backdrop">
          <section className="voice-consent-dialog" role="dialog" aria-modal="true" aria-labelledby="voice-consent-heading" aria-describedby="voice-consent-copy">
            <p className="eyebrow">ACCESSIBILITY PREFERENCE</p>
            <h2 id="voice-consent-heading">Would you like spoken guidance?</h2>
            <p id="voice-consent-copy">CurrencyAI can read page guidance, scan results and customer-care replies aloud. You can change this any time in Settings. All touch and keyboard controls remain available.</p>
            <button ref={consentButton} type="button" className="button primary" onClick={() => setEnabled(true)}>Turn on spoken guidance</button>
            <button type="button" className="button secondary" onClick={() => setEnabled(false)}>Keep voice guidance off</button>
          </section>
        </div>
      )}
    </Context>
  );
}
