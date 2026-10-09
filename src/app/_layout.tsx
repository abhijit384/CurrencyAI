import { VoiceGuidanceProvider, useVoiceEnvironment } from '@/accessibility/VoiceGuidanceProvider';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { Stack, usePathname, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ScanProvider } from '@/contexts/ScanContext';
import { palette } from '@/theme';
import { checkApiHealth } from '@/api/client';
import { VoiceConsentPrompt } from '@/accessibility/VoiceConsentPrompt';
import { VoiceCommandButton } from '@/components/VoiceCommandButton';
import { HandsFreeVoiceCommands } from '@/components/HandsFreeVoiceCommands';
import { missingProfileFields } from '@/auth/profileCompletion';
import { voiceRouter } from '@/accessibility/voiceNavigation';
import { registerGlobalVoiceActionHandler } from '@/accessibility/voiceCommandActions';
import type { VoiceAction } from '@/accessibility/voiceCommands';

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
  const { settings, update, theme } = useSettings();
  const current = palette(theme);
  const { user, loading } = useAuth();
  const route = usePathname();
  const { ready } = useVoiceEnvironment();
  const missingProfile = missingProfileFields(user);
  const awaitingOtp = route.endsWith('/auth/otp');
  const completingProfile = !loading && Boolean(user) && missingProfile.length > 0 && !awaitingOtp;
  const onProfileCompletionRoute = route.endsWith('/auth/complete-profile');
  useEffect(() => registerGlobalVoiceActionHandler((action: VoiceAction) => {
    if (action === 'enable-voice-guidance') {
      update({ voiceGuidance: true });
      return 'Voice guidance is on. Hands-free commands are starting.';
    }
    if (action === 'disable-voice-guidance') {
      update({ voiceGuidance: false });
      return 'Voice guidance and hands-free commands are off.';
    }
    if (action === 'set-language-english' || action === 'set-language-hindi' || action === 'set-language-bengali') {
      const language = action === 'set-language-hindi' ? 'hi' : action === 'set-language-bengali' ? 'bn' : 'en';
      update({ language });
      return language === 'hi' ? 'भाषा हिंदी में बदल गई है।' : language === 'bn' ? 'ভাষা বাংলায় বদলে গেছে।' : 'Language changed to English.';
    }
    return null;
  }), [update]);
  useEffect(() => {
    if (completingProfile && !onProfileCompletionRoute) {
      voiceRouter.replace('/auth/complete-profile' as Href);
    }
  }, [completingProfile, onProfileCompletionRoute]);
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
    <>
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: current.background },
        headerTintColor: current.text,
        contentStyle: { backgroundColor: current.background },
        animation: settings.reducedMotion ? 'none' : 'fade',
        headerRight: user && !loading ? () => <VoiceCommandButton /> : undefined,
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
      <Stack.Screen
        name="auth/complete-profile"
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="scan/camera" options={{ title: 'Scan currency' }} />
      <Stack.Screen
        name="scan/processing"
        options={{ title: 'Analyzing', gestureEnabled: false }}
      />
      <Stack.Screen name="scan/result" options={{ title: 'Result', gestureEnabled: false }} />
    </Stack>
    {completingProfile && !onProfileCompletionRoute && (
      <View
        accessibilityLiveRegion="polite"
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 14,
          padding: 28,
          backgroundColor: current.background,
        }}
      >
        <ActivityIndicator color={current.emerald} />
        <Text style={{ color: current.text, textAlign: 'center' }}>
          Your profile needs one required step before CurrencyAI opens.
        </Text>
      </View>
    )}
    <VoiceConsentPrompt route={route} />
    <HandsFreeVoiceCommands
      enabled={settings.voiceGuidance && Boolean(user) && !loading && !completingProfile && !awaitingOtp}
      language={settings.language}
    />
    </>
  );
}
