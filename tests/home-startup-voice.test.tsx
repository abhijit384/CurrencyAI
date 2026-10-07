import React, { type Context } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHooks } from './helpers/hook-renderer';

type Scene = { route: string; focused: boolean; navigation: typeof homeNavigation };
const state = vi.hoisted(() => ({
  user: null as { id: string } | null,
  loading: true,
  hydrated: true,
  settings: { voiceGuidance: true, language: 'en', speechRate: 0.9 },
  appState: 'active' as string | null,
  events: new Map<string, Set<() => void>>(),
  voices: vi.fn<() => Promise<unknown[]>>(),
  speak: vi.fn(),
  stop: vi.fn(async () => {}),
  context: null as Context<Scene> | null,
}));
vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  Text: () => null,
  AppState: {
    get currentState() {
      return state.appState;
    },
    addEventListener: (event: string, listener: () => void) => {
      const listeners = state.events.get(event) ?? new Set();
      listeners.add(listener);
      state.events.set(event, listeners);
      return { remove: () => listeners.delete(listener) };
    },
  },
  AccessibilityInfo: {
    isScreenReaderEnabled: async () => false,
    addEventListener: () => ({ remove: () => {} }),
    sendAccessibilityEvent: vi.fn(),
  },
}));
vi.mock('expo-speech', () => ({
  getAvailableVoicesAsync: state.voices,
  speak: state.speak,
  stop: state.stop,
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: state.user, loading: state.loading }),
}));
vi.mock('@/contexts/SettingsContext', () => ({
  useSettings: () => ({ settings: state.settings, hydrated: state.hydrated }),
}));
vi.mock('expo-router', async () => {
  const React = await import('react');
  state.context = React.createContext<Scene>(null!);
  const scene = () => React.useContext(state.context!);
  return {
    usePathname: () => scene().route,
    useNavigation: () => scene().navigation,
    // Mirrors Router's initial isFocused check plus focus/blur effect cleanup.
    useFocusEffect: (callback: () => void | (() => void)) => {
      const { focused, navigation } = scene();
      React.useEffect(() => {
        if (focused && navigation.isFocused()) return callback();
      }, [callback, focused, navigation]);
    },
  };
});
import { VoiceGuidanceProvider, useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { useHomeVoice } from '@/accessibility/useHomeVoice';
import { voiceGuidance } from '@/accessibility/VoiceAssistantService';
import { voiceStrings } from '@/accessibility/voiceStrings';

let homeFocused = true;
const homeNavigation = {
  isFocused: () => homeFocused,
  addListener: () => () => {},
};
const otherNavigation = { isFocused: () => !homeFocused, addListener: () => () => {} };
let facade: ReturnType<typeof useHomeVoice>;
function HomeProbe() {
  facade = useHomeVoice();
  return null;
}
function OtherProbe({ screen }: { screen: 'camera' | 'login' | 'history' | 'welcome' }) {
  useScreenVoice(screen, screen === 'login' ? voiceStrings.login : `${screen} intro`);
  return null;
}
function App({
  route = '/home',
  other = 'history',
}: {
  route?: string;
  other?: 'camera' | 'login' | 'history' | 'welcome';
}) {
  const SceneContext = state.context!;
  return (
    <SceneContext.Provider value={{ route, focused: true, navigation: homeNavigation }}>
      <VoiceGuidanceProvider>
        <SceneContext.Provider
          value={{ route: '/home', focused: homeFocused, navigation: homeNavigation }}
        >
          <HomeProbe />
        </SceneContext.Provider>
        {!homeFocused && (
          <SceneContext.Provider value={{ route, focused: true, navigation: otherNavigation }}>
            <OtherProbe screen={other} />
          </SceneContext.Provider>
        )}
      </VoiceGuidanceProvider>
    </SceneContext.Provider>
  );
}
function deferredVoices() {
  let resolve!: (value: unknown[]) => void;
  const promise = new Promise<unknown[]>((done) => {
    resolve = done;
  });
  state.voices.mockImplementation(() => promise);
  return () => resolve([{ identifier: 'en-IN' }]);
}
function activity(value: string | null) {
  state.appState = value;
  for (const listener of state.events.get('change') ?? []) listener();
}
const homeCalls = () => state.speak.mock.calls.filter(([text]) => String(text).endsWith(voiceStrings.home));
let mounted: ReturnType<typeof renderHooks> | undefined;
beforeEach(() => {
  vi.stubGlobal('__DEV__', true);
  vi.spyOn(console, 'info').mockImplementation(() => {});
  voiceGuidance.leaveCurrent();
  voiceGuidance.setActive(true);
  voiceGuidance.configure(true, 'en-IN', 0.9);
  state.speak.mockClear();
  state.stop.mockClear();
  state.voices.mockReset().mockResolvedValue([{ identifier: 'en-IN' }]);
  state.user = { id: 'restored-user' };
  state.loading = false;
  state.hydrated = true;
  state.settings = { voiceGuidance: true, language: 'en', speechRate: 0.9 };
  state.appState = 'active';
  homeFocused = true;
});
afterEach(async () => {
  mounted?.unmount();
  await mounted?.settle();
  mounted = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Home intro belongs to authenticated focus, not startup timing', () => {
  it('A: preserves existing no-session Welcome and Login narration', async () => {
    state.user = null;
    homeFocused = false;
    mounted = renderHooks(<App route="/auth/welcome" other="welcome" />);
    await mounted.settle();
    mounted.update(<App route="/auth/login" other="login" />);
    await mounted.settle();
    expect(homeCalls()).toHaveLength(0);
    expect(state.speak.mock.calls.map(([text]) => text)).toEqual([
      'welcome intro',
      voiceStrings.login,
    ]);
  });
  it('B: waits for restored auth, settled route and native readiness, then speaks once', async () => {
    state.loading = true;
    state.user = null;
    const nativeReady = deferredVoices();
    mounted = renderHooks(<App route="/" />);
    await mounted.settle();
    expect(facade.owner).toBeNull();
    state.loading = false;
    state.user = { id: 'restored-user' };
    mounted.update(<App route="/" />);
    await mounted.settle();
    expect(facade.owner).toBeNull();
    mounted.update(<App />);
    await mounted.settle();
    expect(facade.owner?.screen).toBe('home');
    expect(homeCalls()).toHaveLength(0);
    nativeReady();
    await mounted.settle();
    expect(homeCalls()).toHaveLength(1);
    expect(voiceGuidance.isCurrent(facade.owner)).toBe(true);
  });
  it('C: rerender, profile and settings updates do not repeat the focus intro', async () => {
    mounted = renderHooks(<App />);
    await mounted.settle();
    state.user = { id: 'same-user-new-profile' };
    state.settings = { ...state.settings, speechRate: 1.1, language: 'hi' };
    mounted.update(<App />);
    await mounted.settle();
    state.settings = { ...state.settings, voiceGuidance: false };
    mounted.update(<App />);
    await mounted.settle();
    state.settings = { ...state.settings, voiceGuidance: true };
    mounted.update(<App />);
    await mounted.settle();
    expect(homeCalls()).toHaveLength(1);
    facade.repeat();
    await mounted.settle();
    expect(homeCalls()).toHaveLength(2);
  });
  it('D: pending Home is discarded after immediate Scan navigation', async () => {
    const nativeReady = deferredVoices();
    mounted = renderHooks(<App />);
    await mounted.settle();
    const staleOwner = facade.owner;
    homeFocused = false;
    mounted.update(<App route="/scan/camera" other="camera" />);
    nativeReady();
    await mounted.settle();
    expect(homeCalls()).toHaveLength(0);
    expect(voiceGuidance.isCurrent(staleOwner)).toBe(false);
    expect(state.speak.mock.calls.map(([text]) => text)).toEqual(['camera intro']);
  });
  it('E: manual navigation back starts a fresh Home focus and speaks once', async () => {
    mounted = renderHooks(<App />);
    await mounted.settle();
    homeFocused = false;
    mounted.update(<App route="/history" />);
    await mounted.settle();
    homeFocused = true;
    mounted.update(<App />);
    await mounted.settle();
    mounted.update(<App />);
    await mounted.settle();
    expect(homeCalls()).toHaveLength(2);
  });
  it('F: logout gives Login ownership and cancels late Home', async () => {
    const nativeReady = deferredVoices();
    mounted = renderHooks(<App />);
    await mounted.settle();
    state.user = null;
    homeFocused = false;
    mounted.update(<App route="/auth/login" other="login" />);
    nativeReady();
    await mounted.settle();
    expect(homeCalls()).toHaveLength(0);
    expect(state.speak.mock.calls.map(([text]) => text)).toEqual([voiceStrings.login]);
  });
  it('brief background/foreground does not replay a delivered Home intro', async () => {
    mounted = renderHooks(<App />);
    await mounted.settle();
    activity('background');
    await mounted.settle();
    activity('active');
    await mounted.settle();
    expect(homeCalls()).toHaveLength(1);
    expect(facade.isCurrent()).toBe(true);
  });
  it('startup AppState synchronization cannot consume the pending Home intro', async () => {
    state.appState = null;
    mounted = renderHooks(<App />);
    await mounted.settle();
    expect(homeCalls()).toHaveLength(0);
    expect(facade.owner).toBeNull();
    activity('active');
    await mounted.settle();
    expect(homeCalls()).toHaveLength(1);
  });
  it('a backgrounded pending intro uses the new owner when foregrounded', async () => {
    const nativeReady = deferredVoices();
    mounted = renderHooks(<App />);
    await mounted.settle();
    const originalOwner = facade.owner;
    activity('background');
    await mounted.settle();
    nativeReady();
    await mounted.settle();
    expect(homeCalls()).toHaveLength(0);
    activity('active');
    await mounted.settle();
    expect(facade.owner?.id).not.toBe(originalOwner?.id);
    expect(homeCalls()).toHaveLength(1);
  });
  it('Stop during native initialization suppresses deferred automatic speech', async () => {
    const nativeReady = deferredVoices();
    mounted = renderHooks(<App />);
    await mounted.settle();
    facade.stop();
    nativeReady();
    await mounted.settle();
    expect(homeCalls()).toHaveLength(0);
  });
});
