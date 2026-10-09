import { useEffect, useState } from 'react';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { useLocalSearchParams, type Href } from 'expo-router';
import { voiceRouter as router } from '@/accessibility/voiceNavigation';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import {
  AuthRepeat as RepeatInstruction,
  AuthButton,
  AuthCard,
  AuthField,
  AuthHeader,
  AuthLayout,
  AuthLink,
  AuthNotice,
  AuthSteps,
} from '@/components/auth/AuthUI';
import { haptics } from '@/accessibility/haptics';
import { useAuth } from '@/contexts/AuthContext';
import { useSettings } from '@/contexts/SettingsContext';
import { authTheme as a } from '@/theme';
import { useAuthForm } from '@/auth/useAuthForm';
import { missingProfileFields } from '@/auth/profileCompletion';

const seconds = (value?: string) => {
  const number = Number(value ?? 60);
  return Number.isFinite(number) ? Math.min(60, Math.max(0, number)) : 60;
};
export default function VerifyCodeScreen({ reset = false }: { reset?: boolean }) {
  const params = useLocalSearchParams<{
    challengeId?: string;
    emailHint?: string;
    purpose?: string;
    firstLogin?: string;
    resendAvailableInSeconds?: string;
  }>();
  const voice = useScreenVoice(
    reset ? 'reset-otp' : 'otp',
    reset ? voiceStrings.resetOtp : voiceStrings.otp,
  );
  const form = useAuthForm(voice);
  const auth = useAuth();
  const { settings } = useSettings();
  const [code, setCode] = useState('');
  const [resent, setResent] = useState(false);
  const [deadline, setDeadline] = useState(
    () => Date.now() + seconds(params.resendAvailableInSeconds) * 1000,
  );
  const [countdown, setCountdown] = useState(() => seconds(params.resendAvailableInSeconds));
  const [action, setAction] = useState<'verify' | 'resend'>('verify');
  useEffect(() => {
    const update = () => setCountdown(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [deadline]);
  const validSession = Boolean(
    params.challengeId && (reset || params.purpose === 'signup' || params.purpose === 'login'),
  );
  const submit = () => {
    if (!validSession) {
      form.validate({ code: 'Verification session is missing. Go back and request a new code.' });
      return;
    }
    if (
      !form.validate(/^\d{6}$/.test(code) ? {} : { code: 'Enter the six digit verification code.' })
    )
      return;
    setAction('verify');
    void form.run(async (signal) => {
      let verifiedUser: Awaited<ReturnType<typeof auth.verifyOtp>> = null;
      if (reset) await auth.verifyPasswordReset(params.challengeId!, code, signal);
      else {
        verifiedUser = await auth.verifyOtp(
          params.purpose as 'signup' | 'login',
          params.challengeId!,
          code,
          signal,
        );
      }
      if (!voice.isCurrent() || signal.aborted) return;
      setCode('');
      void haptics.success(settings.haptics);
      if (!reset && verifiedUser && missingProfileFields(verifiedUser).length > 0) {
        router.replace(
          (`/auth/complete-profile?firstLogin=${params.firstLogin === '1' ? '1' : '0'}`) as Href,
        );
        return;
      }
      router.replace(
        reset
          ? '/auth/reset-password'
          : params.purpose === 'signup'
            ? '/auth/accessibility'
            : params.firstLogin === '1'
              ? '/auth/accessibility'
              : '/(tabs)/home',
      );
    }, 'Unable to verify the code. Please try again.');
  };
  const resend = () => {
    if (!validSession || countdown > 0) return;
    setAction('resend');
    setResent(false);
    void form.run(async (signal) => {
      const result = await auth.resendOtp(params.challengeId!, signal);
      if (!voice.isCurrent() || signal.aborted) return;
      setCode('');
      setResent(true);
      form.clearField('code');
      setDeadline(Date.now() + result.resendAvailableInSeconds * 1000);
      voice.speak(
        'RESENT',
        reset
          ? 'If an account exists, a new reset code has been sent.'
          : 'A new verification code has been sent. Enter the six digit code.',
        'FORM_INSTRUCTION',
        'GUIDANCE',
      );
      form.focus('code');
    }, 'Unable to resend the code. Please try again.');
  };
  return (
    <AuthLayout>
      <AuthHeader
        eyebrow={reset ? 'PASSWORD RECOVERY' : 'ONE MORE STEP'}
        title={reset ? 'Verify your reset code' : 'Check your email'}
        description={
          reset
            ? 'If an account exists for this email, a reset code has been sent.'
            : 'Enter the six digit code sent to your email to continue.'
        }
      />
      {(reset || params.purpose === 'signup') && <AuthSteps active={1} reset={reset} />}
      <AuthCard>
        <Text style={{ color: a.mint, fontSize: 16, fontWeight: '600', textAlign: 'center' }}>
          {params.emailHint}
        </Text>
        <AuthField
          label={reset ? 'Reset code' : 'Verification code'}
          inputRef={(node) => {
            form.register('code', node);
          }}
          value={code}
          placeholder="6 digit code"
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          returnKeyType="done"
          submitBehavior="submit"
          onSubmitEditing={submit}
          onChangeText={(value) => {
            setCode(value.replace(/\D/g, '').slice(0, 6));
            form.clearField('code');
          }}
          onFocus={() =>
            form.instruct('code', 'Enter the six digit code. Your code will not be spoken aloud.')
          }
          error={form.errors.code}
          editable={!form.busy}
          style={{ fontSize: 24, letterSpacing: 3, textAlign: 'center' }}
        />
        <Text style={{ color: a.muted, fontSize: 13, lineHeight: 21, textAlign: 'center' }}>
          The code expires in 5 minutes. You can paste all six digits.
        </Text>
        <AuthNotice text={form.error} />
        <AuthNotice
          success
          text={
            resent
              ? reset
                ? 'If an account exists, a new reset code has been sent.'
                : 'A new verification code has been sent.'
              : ''
          }
        />
        <AuthButton
          label={
            form.busy && action === 'verify'
              ? 'Verifying code…'
              : reset
                ? 'Verify reset code'
                : 'Verify email'
          }
          busy={form.busy && action === 'verify'}
          disabled={form.busy || !validSession}
          onPress={submit}
        />
        <AuthLink
          label={
            form.busy && action === 'resend'
              ? 'Sending code…'
              : countdown > 0
                ? 'Resend code when the timer ends'
                : 'Resend code'
          }
          disabled={form.busy || countdown > 0 || !validSession}
          onPress={resend}
        />
        {countdown > 0 && (
          <Text
            accessible={false}
            importantForAccessibility="no"
            accessibilityElementsHidden
            style={{ color: a.muted, textAlign: 'center', fontSize: 13 }}
          >
            Resend available in {countdown}s
          </Text>
        )}
        <AuthLink
          label={reset ? 'Use a different email' : 'Change email'}
          disabled={form.busy}
          onPress={() => {
            auth.clearPasswordReset();
            if (reset) router.replace('/auth/forgot-password');
            else router.back();
          }}
        />
      </AuthCard>
      <RepeatInstruction voice={voice} />
    </AuthLayout>
  );
}
