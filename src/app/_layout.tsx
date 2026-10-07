import { VoiceGuidanceProvider, useVoiceEnvironment } from '@/accessibility/VoiceGuidanceProvider';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ScanProvider } from '@/contexts/ScanContext';
import { palette } from '@/theme';
import { checkApiHealth } from '@/api/client';

export default function RootLayout() {
  useEffect(() => {
    if (__DEV__) {
      void checkApiHealth();
    }
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SettingsProvider>
          <VoiceGuidanceProvider>
            <AuthProvider>
              <ScanProvider>
                <ThemedStatusBar />
                <AccessibleStack />
              </ScanProvider>
            </AuthProvider>
          </VoiceGuidanceProvider>
        </SettingsProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function ThemedStatusBar() {
  const { theme } = useSettings();
  return <StatusBar style={theme === 'light' ? 'dark' : 'light'} />;
}

function AccessibleStack() {
  const { settings } = useSettings();
  const { theme } = useSettings();
  const current = palette(theme);
  const { user, loading } = useAuth();
  const route = usePathname();
  const { ready } = useVoiceEnvironment();
  useEffect(() => {
    if (__DEV__)
      console.info('[CurrencyAI Startup]', {
        authHydrated: !loading,
        authenticated: Boolean(user),
        route,
        voiceProviderReady: ready,
      });
  }, [loading, user, route, ready]);
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: current.background },
        headerTintColor: current.text,
        contentStyle: { backgroundColor: current.background },
        animation: settings.reducedMotion ? 'none' : 'fade',
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="auth/welcome" options={{ headerShown: false }} />
      <Stack.Screen name="auth/login" options={{ headerShown: false }} />
      <Stack.Screen name="auth/signup" options={{ headerShown: false }} />
      <Stack.Screen name="auth/otp" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="auth/forgot-password" options={{ headerShown: false }} />
      <Stack.Screen name="auth/reset-otp" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen
        name="auth/reset-password"
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen
        name="auth/reset-success"
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen
        name="auth/accessibility"
        options={{ title: 'Accessibility', gestureEnabled: false }}
      />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="scan/camera" options={{ title: 'Scan currency' }} />
      <Stack.Screen
        name="scan/processing"
        options={{ title: 'Analyzing', gestureEnabled: false }}
      />
      <Stack.Screen name="scan/result" options={{ title: 'Result', gestureEnabled: false }} />
    </Stack>
  );
}
