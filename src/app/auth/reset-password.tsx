import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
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
  PasswordGuide,
} from '@/components/auth/AuthUI';
import { useAuth } from '@/contexts/AuthContext';
import { useSettings } from '@/contexts/SettingsContext';
import { haptics } from '@/accessibility/haptics';
import { passwordErrors } from '@/auth/validation';
import { useAuthForm } from '@/auth/useAuthForm';
export default function ResetPassword() {
  const auth = useAuth();
  const validSession = auth.hasPasswordReset();
  const voice = useScreenVoice(
    'reset-password',
    validSession
      ? voiceStrings.resetPassword
      : 'Reset verification has expired or is missing. Request a new reset code to continue.',
  );
  const form = useAuthForm(voice);
  const { settings } = useSettings();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [focused, setFocused] = useState(false);
  const { clearPasswordReset } = auth;
  useFocusEffect(
    useCallback(
      () => () => {
        clearPasswordReset();
        setPassword('');
        setConfirm('');
      },
      [clearPasswordReset],
    ),
  );
  const submit = () => {
    if (!form.validate(passwordErrors(password, confirm))) return;
    void form.run(async (signal) => {
      await auth.resetPassword(password, confirm, signal);
      if (!voice.isCurrent() || signal.aborted) return;
      setPassword('');
      setConfirm('');
      void haptics.success(settings.haptics);
      router.replace('/auth/reset-success');
    }, 'Unable to update your password. Please try again.');
  };
  return (
    <AuthLayout>
      <AuthHeader
        eyebrow="PASSWORD RECOVERY"
        title="A fresh start."
        description="Choose a new password for your CurrencyAI account."
      />
      <AuthSteps active={2} reset />
      <AuthCard>
        {!validSession ? (
          <>
            <AuthNotice text="Reset verification has expired or is missing. Request a new code to continue." />
            <AuthLink
              label="Request a new reset code"
              onPress={() => router.replace('/auth/forgot-password')}
            />
          </>
        ) : (
          <>
            <AuthField
              password
              label="New password"
              placeholder="Create a new password"
              value={password}
              inputRef={(node) => {
                form.register('password', node);
              }}
              error={form.errors.password}
              onChangeText={(value) => {
                setPassword(value);
                form.clearField('password');
              }}
              onFocus={() => {
                setFocused(true);
                form.instruct('password', voiceStrings.password);
              }}
              onBlur={() => setFocused(false)}
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => form.focus('confirm')}
              editable={!form.busy}
            />
            <PasswordGuide value={password} confirm={confirm} voice={voice} focused={focused} />
            <AuthField
              password
              label="Confirm new password"
              placeholder="Re-enter your new password"
              value={confirm}
              inputRef={(node) => {
                form.register('confirm', node);
              }}
              error={form.errors.confirm}
              onChangeText={(value) => {
                setConfirm(value);
                form.clearField('confirm');
              }}
              onFocus={() => form.instruct('confirm', voiceStrings.confirm)}
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="done"
              submitBehavior="submit"
              onSubmitEditing={submit}
              editable={!form.busy}
            />
            <AuthNotice text={form.error} />
            <AuthButton
              label={form.busy ? 'Updating password…' : 'Update password'}
              busy={form.busy}
              onPress={submit}
            />
          </>
        )}
      </AuthCard>
      <RepeatInstruction voice={voice} />
    </AuthLayout>
  );
}
