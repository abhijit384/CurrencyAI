import { useState } from 'react';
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
  AuthNotice,
  AuthSteps,
} from '@/components/auth/AuthUI';
import { useAuth } from '@/contexts/AuthContext';
import { emailErrors } from '@/auth/validation';
import { useAuthForm } from '@/auth/useAuthForm';
export default function ForgotPassword() {
  const voice = useScreenVoice('forgot-password', voiceStrings.forgotPassword);
  const form = useAuthForm(voice);
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const submit = () => {
    if (!form.validate(emailErrors(email))) return;
    void form.run(async (signal) => {
      const challenge = await auth.requestPasswordReset(email, signal);
      if (!voice.isCurrent() || signal.aborted) return;
      router.push({ pathname: '/auth/reset-otp', params: { ...challenge } });
    }, 'Unable to request a reset code. Please try again.');
  };
  return (
    <AuthLayout>
      <AuthHeader
        eyebrow="PASSWORD RECOVERY"
        title="Let’s get you back in."
        description="Enter your account email. We’ll help you reset your password securely."
      />
      <AuthSteps active={0} reset />
      <AuthCard>
        <AuthField
          label="Email address"
          placeholder="you@example.com"
          value={email}
          inputRef={(node) => {
            form.register('email', node);
          }}
          error={form.errors.email ?? (touched ? emailErrors(email).email : undefined)}
          onChangeText={(value) => {
            setEmail(value);
            form.clearField('email');
          }}
          onBlur={() => setTouched(true)}
          onFocus={() => form.instruct('email', 'Enter the email address used for your account.')}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="done"
          onSubmitEditing={submit}
          editable={!form.busy}
        />
        <AuthNotice text={form.error} />
        <AuthButton
          label={form.busy ? 'Requesting reset code…' : 'Send reset code'}
          busy={form.busy}
          onPress={submit}
        />
      </AuthCard>
      <RepeatInstruction voice={voice} />
    </AuthLayout>
  );
}
