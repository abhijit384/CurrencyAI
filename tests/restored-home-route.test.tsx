import React, { useContext, useLayoutEffect, useState, type Context, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHooks } from './helpers/hook-renderer';

type RouteState = { path: string; replace: (path: string) => void };
const native = vi.hoisted(() => ({
  token: vi.fn<() => Promise<string | null>>(),
  api: vi.fn(),
  speak: vi.fn(),
  route: null as Context<RouteState> | null,
}));
vi.mock('@/storage/tokenStorage', () => ({
  tokenStorage: { get: native.token, clear: vi.fn(async () => {}), set: vi.fn() },
}));
vi.mock('@/api/client', () => ({ apiRequest: native.api }));
vi.mock('@/components/ui', () => ({ Screen: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/contexts/SettingsContext', () => ({
  useSettings: () => ({
    hydrated: true,
    settings: { voiceGuidance: true, language: 'en', speechRate: 0.9 },
  }),
}));
vi.mock('expo-speech', () => ({
  getAvailableVoicesAsync: async () => [{ identifier: 'en-IN' }],
  stop: async () => {},
  speak: native.speak,
}));
vi.mock('react-native', () => ({
  Text: () => null,
  ActivityIndicator: () => null,
  Platform: { OS: 'android' },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => {} }) },
  AccessibilityInfo: {
    isScreenReaderEnabled: async () => false,
    addEventListener: () => ({ remove: () => {} }),
  },
}));
vi.mock('expo-router', async () => {
  const React = await import('react');
  native.route = React.createContext<RouteState>(null!);
  const navigation = { isFocused: () => true, addListener: () => () => {} };
  return {
    usePathname: () => React.useContext(native.route!).path,
    useNavigation: () => navigation,
    useFocusEffect: (callback: () => void | (() => void)) => React.useEffect(callback, [callback]),
    Redirect: ({ href }: { href: string }) => {
      const { replace } = React.useContext(native.route!);
      React.useEffect(() => {
        replace(href === '/(tabs)/home' ? '/home' : href);
      }, [href, replace]);
      return null;
    },
  };
});
import { AuthProvider } from '@/contexts/AuthContext';
import Index from '@/app/index';
import { VoiceGuidanceProvider, useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { useHomeVoice } from '@/accessibility/useHomeVoice';
import { voiceGuidance } from '@/accessibility/VoiceAssistantService';
import { voiceStrings } from '@/accessibility/voiceStrings';

let navigate: (path: string) => void;
let currentRoute = '';
function Home() {
  useHomeVoice();
  return null;
}
function SignedOut({ login }: { login: boolean }) {
  useScreenVoice(login ? 'login' : 'welcome', login ? voiceStrings.login : voiceStrings.welcome);
  return null;
}
function Routes() {
  const { path } = useContext(native.route!);
  useLayoutEffect(() => {
    currentRoute = path;
  }, [path]);
  if (path === '/') return <Index />;
  if (path === '/home') return <Home />;
  return <SignedOut login={path === '/auth/login'} />;
}
function App() {
  const [path, replace] = useState('/');
  useLayoutEffect(() => {
    navigate = replace;
  }, []);
  const RouteContext = native.route!;
  return (
    <RouteContext.Provider value={{ path, replace }}>
      <VoiceGuidanceProvider>
        <AuthProvider>
          <Routes />
        </AuthProvider>
      </VoiceGuidanceProvider>
    </RouteContext.Provider>
  );
}
let mounted: ReturnType<typeof renderHooks> | undefined;
beforeEach(() => {
  vi.stubGlobal('__DEV__', false);
  voiceGuidance.leaveCurrent();
  voiceGuidance.setActive(true);
  native.speak.mockClear();
  native.api.mockReset();
  native.token.mockReset();
  currentRoute = '';
});
afterEach(async () => {
  mounted?.unmount();
  await mounted?.settle();
  mounted = undefined;
  vi.unstubAllGlobals();
});
describe('real auth hydration and index redirect into Home voice', () => {
  it('restores stored session via /auth/me, redirects automatically, speaks Home once', async () => {
    let restore!: (value: object) => void;
    native.token.mockResolvedValue('fixture-token');
    native.api.mockImplementation(
      () =>
        new Promise((done) => {
          restore = done;
        }),
    );
    mounted = renderHooks(<App />);
    await mounted.settle();
    expect(currentRoute).toBe('/');
    expect(native.speak).not.toHaveBeenCalled();
    expect(native.api).toHaveBeenCalledWith('/auth/me');
    restore({ user: { id: '1', name: 'User', email: 'fixture@example.com', emailVerified: true } });
    await mounted.settle();
    expect(currentRoute).toBe('/home');
    const homeGreeting = native.speak.mock.calls.map(([text]) => String(text));
    expect(homeGreeting).toHaveLength(1);
    const firstHomeGreeting = homeGreeting[0] ?? '';
    expect(firstHomeGreeting).toContain('User.');
    expect(firstHomeGreeting.endsWith(voiceStrings.home)).toBe(true);
    mounted.update(<App />);
    await mounted.settle();
    expect(native.speak).toHaveBeenCalledTimes(1);
  });
  it('no saved token preserves Welcome redirect and manual Login narration', async () => {
    native.token.mockResolvedValue(null);
    mounted = renderHooks(<App />);
    await mounted.settle();
    expect(currentRoute).toBe('/auth/welcome');
    expect(native.api).not.toHaveBeenCalled();
    expect(native.speak.mock.calls.map(([text]) => text)).toEqual([voiceStrings.welcome]);
    navigate('/auth/login');
    await mounted.settle();
    expect(native.speak.mock.calls.map(([text]) => text)).toEqual([
      voiceStrings.welcome,
      voiceStrings.login,
    ]);
  });
});
