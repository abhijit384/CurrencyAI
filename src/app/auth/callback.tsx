import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { useLocalSearchParams } from 'expo-router';
import { voiceRouter as router } from '@/accessibility/voiceNavigation';
import { Screen } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { palette } from '@/theme';
import { useSettings } from '@/contexts/SettingsContext';

const messages: Record<string, string> = {
  ACCOUNT_LINK_REQUIRED: 'An account already exists with this email. Sign in with your CurrencyAI account first. Provider account linking is not available yet.',
  OAUTH_PROVIDER_UNAVAILABLE: 'This sign-in option is temporarily unavailable. Try again later or use email.',
  OAUTH_STATE_INVALID: 'This sign-in session expired or could not be verified. Start again from CurrencyAI.',
  OAUTH_IDENTITY_INVALID: 'The provider could not verify your sign-in. Try again or use email.',
  OAUTH_EXCHANGE_INVALID: 'This sign-in link expired or was already used. Start again from CurrencyAI.',
};
export default function OAuthCallback() {
  const { code, error } = useLocalSearchParams<{ code?: string | string[]; error?: string | string[] }>();
  const { completeOAuth } = useAuth();
  const { theme } = useSettings();
  const current = palette(theme);
  const [failure, setFailure] = useState('');
  const started = useRef(false);
  const incomingCode = Array.isArray(code) ? code[0] : code;
  const incomingError = Array.isArray(error) ? error[0] : error;
  const callbackFailure = incomingError
    ? messages[incomingError] ?? 'Sign-in could not be completed. Start again or use email.'
    : !incomingCode || incomingCode.length > 256
      ? messages.OAUTH_EXCHANGE_INVALID!
      : '';
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (callbackFailure || !incomingCode) return;
    const controller = new AbortController();
    void completeOAuth(incomingCode, controller.signal).then((challenge) => {
      if (!controller.signal.aborted) router.replace({
        pathname: '/auth/otp',
        params: { ...challenge, purpose: 'login', firstLogin: challenge.firstLogin ? '1' : '0' },
      });
    }).catch(() => {
      if (!controller.signal.aborted) setFailure('Sign-in could not be completed. Start again or use email.');
    });
    return () => controller.abort();
  }, [callbackFailure, incomingCode, completeOAuth]);
  const message = failure || callbackFailure || 'Completing your secure sign-in…';
  return <Screen style={{ justifyContent: 'center', alignItems: 'center', gap: 18 }}>
    {message.startsWith('Completing') && <ActivityIndicator size="large" color={current.emerald} />}
    <Text accessibilityRole="text" style={{ color: current.text, textAlign: 'center', fontSize: 17, lineHeight: 25 }}>{message}</Text>
  </Screen>;
}
