import { View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { voiceRouter as router } from '@/accessibility/voiceNavigation';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import {
  AuthRepeat as RepeatInstruction,
  AuthButton,
  AuthCard,
  AuthHeader,
  AuthLayout,
} from '@/components/auth/AuthUI';
import { authTheme as a } from '@/theme';
import { useAuth } from '@/contexts/AuthContext';
export default function ResetSuccess() {
  const auth = useAuth();
  const completed = auth.passwordResetComplete;
  const voice = useScreenVoice(
    'reset-success',
    completed
      ? voiceStrings.resetSuccess
      : 'There is no completed password reset. Return to log in or request a reset code.',
  );
  if (!completed)
    return (
      <AuthLayout back={false}>
        <AuthHeader
          title="Reset verification needed"
          description="Return to log in or request a new password reset code."
        />
        <AuthCard>
          <AuthButton label="Back to log in" onPress={() => router.replace('/auth/login')} />
        </AuthCard>
        <RepeatInstruction voice={voice} />
      </AuthLayout>
    );
  return (
    <AuthLayout back={false}>
      <View
        accessible={false}
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          backgroundColor: '#183F2D',
          borderWidth: 1,
          borderColor: a.emerald,
          justifyContent: 'center',
          alignItems: 'center',
          alignSelf: 'center',
          marginTop: 28,
        }}
      >
        <Text style={{ fontSize: 36, color: a.mint }}>✓</Text>
      </View>
      <AuthHeader
        eyebrow="YOU’RE ALL SET"
        title="Password updated."
        description="Log in with your new password to continue. Your previous sessions have been signed out."
      />
      <AuthCard>
        <AuthButton
          label="Back to log in"
          onPress={() => {
            auth.acknowledgePasswordReset();
            router.replace('/auth/login');
          }}
        />
      </AuthCard>
      <RepeatInstruction voice={voice} />
    </AuthLayout>
  );
}
