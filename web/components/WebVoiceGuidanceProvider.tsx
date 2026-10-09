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
import { usePathname, useRouter } from 'next/navigation';
import { usePreferences } from '@/hooks/usePreferences';
import { WebVoiceManager, type VoiceStatus } from '@/lib/speech';
import { greetingForLanguage, localizeWebText } from '@/lib/localization';
import type { User } from '@/lib/contracts';
import { consumeWebVoiceAction, parseWebVoiceIntent, queueWebVoiceAction, routeForVoiceAction } from '@/lib/voiceCommands';
type VoiceContext = {
  isEnabled: boolean;
  voiceReady: boolean;
  setEnabled: (value: boolean) => void;
  speak: (text: string, key: string, manual?: boolean) => void;
  cancel: () => void;
  announceScreen: (route: string) => void;
  announceStep: (text: string, key: string) => void;
  repeat: () => void;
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
  const router = useRouter();
  const { preferences, update, ready } = usePreferences();
  const [status, setStatus] = useState<VoiceStatus>('starting');
  const [manager] = useState(() => new WebVoiceManager(setStatus));
  const routeRef = useRef(route);
  const consentButton = useRef<HTMLButtonElement>(null);
  const consentPending = Boolean(ready && authReady && user && preferences.voiceConsent === 'pending');
  useLayoutEffect(() => {
    routeRef.current = route;
    if (!ready || !authReady) return;
    manager.setLanguage(preferences.language);
    manager.setEnabled(preferences.voice);
    manager.setGreeting(user ? { id: user.id, text: greetingForLanguage(user.name.split(/\s+/)[0] ?? user.name, preferences.language) } : null);
    manager.announceScreen(route);
  }, [manager, route, preferences.voice, preferences.language, ready, authReady, user]);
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
      repeat: () => manager.repeatCurrent(),
      unlockVoice: () => manager.unlockVoice(),
    }),
    [manager, preferences.voice, status, setEnabled, route],
  );
  return (
    <Context value={value}>
      {children}
      <HandsFreeWebCommands
        enabled={Boolean(ready && authReady && user && preferences.voice)}
        language={preferences.language}
        speechStatus={status}
        route={route}
        router={router}
        manager={manager}
        updatePreferences={update}
      />
      {ready && preferences.voice && status === 'awaiting-interaction' && (
        <div className="voice-notice" role="status">
          <button type="button" onClick={() => manager.unlockVoice()}>
            Voice guidance is on. Tap once to enable audio and microphone access in this browser.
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
            <p id="voice-consent-copy">CurrencyAI can read page guidance, scan results and customer-care replies aloud. You can change this any time in Settings. All touch and keyboard controls remain available. Enabling hands-free commands will request microphone permission.</p>
            <button ref={consentButton} type="button" className="button primary" onClick={() => setEnabled(true)}>Turn on spoken guidance</button>
            <button type="button" className="button secondary" onClick={() => setEnabled(false)}>Keep voice guidance off</button>
          </section>
        </div>
      )}
    </Context>
  );
}

type RecognitionResult = { transcript: string };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<ArrayLike<RecognitionResult> & { isFinal: boolean }> };
type RecognitionErrorEvent = { error: string };
type WebRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type WebRecognitionConstructor = new () => WebRecognition;
type WebWindow = Window & { SpeechRecognition?: WebRecognitionConstructor; webkitSpeechRecognition?: WebRecognitionConstructor };
type HandsFreeProps = {
  enabled: boolean;
  language: 'en' | 'hi' | 'bn';
  speechStatus: VoiceStatus;
  route: string;
  router: ReturnType<typeof useRouter>;
  manager: WebVoiceManager;
  updatePreferences: (patch: Partial<import('@/hooks/usePreferences').Preferences>) => void;
};

function HandsFreeWebCommands({ enabled, language, speechStatus, route, router, manager, updatePreferences }: HandsFreeProps) {
  const [notice, setNotice] = useState('');
  const startRef = useRef<(() => void) | null>(null);
  const pauseRef = useRef<((reason: string, paused: boolean) => void) | null>(null);
  const routeRef = useRef(route);
  const speechRef = useRef(speechStatus);
  useLayoutEffect(() => {
    routeRef.current = route;
    speechRef.current = speechStatus;
  }, [route, speechStatus]);

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let running = false;
    let consecutiveErrors = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let recognition: WebRecognition | null = null;
    const pauseReasons = new Set<string>();
    const canListen = () => !disposed && pauseReasons.size === 0 && document.visibilityState === 'visible';
    const locale = language === 'hi' ? 'hi-IN' : language === 'bn' ? 'bn-IN' : 'en-IN';
    const Constructor = () => {
      const browser = window as WebWindow;
      return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    };
    const start = () => {
      if (running || !canListen()) return;
      const Recognition = Constructor();
      if (!Recognition) {
        setNotice('This browser does not support hands-free voice commands. Use the Voice button or touch controls.');
        return;
      }
      try {
        const instance = new Recognition();
        recognition = instance;
        instance.lang = locale;
        instance.continuous = true;
        instance.interimResults = false;
        instance.maxAlternatives = 1;
        instance.onresult = (event) => {
          for (let index = event.resultIndex; index < event.results.length; index += 1) {
            const result = event.results[index];
            const transcript = result?.[0]?.transcript?.trim();
            if (!result?.isFinal || !transcript) continue;
            const intent = parseWebVoiceIntent(transcript);
            if (!intent) continue;
            consecutiveErrors = 0;
            pauseRef.current?.('command', true);
            if (intent.type === 'navigate') {
              if (routeRef.current !== intent.route) router.push(intent.route);
              else manager.announceStep(localizeWebText('You are already on that page.', language), `voice-already:${Date.now()}`, routeRef.current);
            } else if (intent.action === 'read-screen') {
              manager.repeatCurrent();
            } else if (intent.action === 'go-back') {
              router.back();
            } else if (intent.action === 'enable-voice-guidance') {
              updatePreferences({ voice: true });
              manager.announceStep(localizeWebText('Voice guidance is on.', language), `voice-enabled:${Date.now()}`, routeRef.current);
            } else if (intent.action === 'disable-voice-guidance') {
              updatePreferences({ voice: false });
            } else if (intent.action === 'set-language-english' || intent.action === 'set-language-hindi' || intent.action === 'set-language-bengali') {
              const nextLanguage = intent.action === 'set-language-hindi' ? 'hi' : intent.action === 'set-language-bengali' ? 'bn' : 'en';
              updatePreferences({ language: nextLanguage });
              manager.setLanguage(nextLanguage);
            } else {
              const action = intent.action;
              const target = routeForVoiceAction(action);
              if (target && routeRef.current !== target) {
                queueWebVoiceAction(action);
                router.push(target);
              } else {
                window.dispatchEvent(new CustomEvent('currencyai-voice-action', { detail: { action } }));
                manager.announceStep(localizeWebText('I am doing that now.', language), `voice-action:${action}:${Date.now()}`, routeRef.current);
              }
            }
            setTimeout(() => pauseRef.current?.('command', false), 280);
            return;
          }
        };
        instance.onerror = (event) => {
          running = false;
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setPaused('provider-error', true);
            setNotice('Microphone access is blocked. Allow it in browser settings, then select Enable microphone.');
            return;
          }
          if (event.error === 'aborted' || event.error === 'no-speech') return;
          consecutiveErrors += 1;
          if (consecutiveErrors >= 3) {
            setPaused('provider-error', true);
            setNotice('Hands-free listening paused after repeated speech-service errors. Select Enable microphone to retry.');
            return;
          }
        };
        instance.onend = () => {
          running = false;
          if (canListen()) {
            clearTimeout(timer);
            timer = setTimeout(start, 500);
          }
        };
        instance.start();
        running = true;
        setNotice('Hands-free voice commands are listening. Say scan currency, capture, analyze, history, profile, settings, or customer care.');
      } catch {
        running = false;
        setNotice('Hands-free listening could not start. Select Enable microphone to allow browser access.');
      }
    };
    const setPaused = (reason: string, paused: boolean) => {
      if (paused) pauseReasons.add(reason);
      else pauseReasons.delete(reason);
      if (pauseReasons.size || document.visibilityState !== 'visible') {
        clearTimeout(timer);
        if (running) {
          running = false;
          try { recognition?.stop(); } catch { /* recognition session already ended */ }
        }
      } else {
        clearTimeout(timer);
        timer = setTimeout(start, 150);
      }
    };
    pauseRef.current = setPaused;
    startRef.current = start;
    const manualVoice = (event: Event) => setPaused('manual', Boolean((event as CustomEvent<{ active?: boolean }>).detail?.active));
    const visibility = () => setPaused('hidden', document.visibilityState !== 'visible');
    window.addEventListener('currencyai:manual-voice', manualVoice);
    document.addEventListener('visibilitychange', visibility);
    setPaused('speech', speechRef.current === 'starting' || speechRef.current === 'speaking');
    if (speechRef.current !== 'starting' && speechRef.current !== 'speaking') start();
    return () => {
      disposed = true;
      clearTimeout(timer);
      window.removeEventListener('currencyai:manual-voice', manualVoice);
      document.removeEventListener('visibilitychange', visibility);
      pauseRef.current = null;
      startRef.current = null;
      if (running) {
        try { recognition?.abort(); } catch { /* cleanup */ }
      }
    };
  }, [enabled, language, router, manager, updatePreferences]);

  useEffect(() => {
    pauseRef.current?.('speech', speechStatus === 'starting' || speechStatus === 'speaking');
  }, [speechStatus]);

  useEffect(() => {
    const action = consumeWebVoiceAction();
    if (!action) return;
    const target = routeForVoiceAction(action);
    if (!target || route !== target) { queueWebVoiceAction(action); return; }
    const timer = setTimeout(() => window.dispatchEvent(new CustomEvent('currencyai-voice-action', { detail: { action } })), 180);
    return () => clearTimeout(timer);
  }, [route]);

  if (!enabled || !notice) return null;
  const blocked = /blocked|could not start|paused after|does not support/i.test(notice);
  return (
    <div className="hands-free-voice-notice" role="status" aria-live="polite">
      <span>{notice}</span>
      {blocked && <button type="button" onClick={() => { pauseRef.current?.('provider-error', false); setNotice(''); startRef.current?.(); }}>Enable microphone</button>}
    </div>
  );
}
