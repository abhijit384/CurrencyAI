import { useState } from 'react';
import { Text } from 'react-native';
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
import { haptics } from '@/accessibility/haptics';
import { useAuth } from '@/contexts/AuthContext';
import { useSettings } from '@/contexts/SettingsContext';
import { authTheme } from '@/theme';
import { loginErrors, signupErrors, type Field } from '@/auth/validation';
import { useAuthForm } from '@/auth/useAuthForm';

export default function AccountFormScreen({ mode }: { mode: 'signup' | 'login' }) {
  const isSignup = mode === 'signup';
  const voice = useScreenVoice(mode, isSignup ? voiceStrings.signup : voiceStrings.login);
  const form = useAuthForm(voice);
  const auth = useAuth();
  const { settings, t } = useSettings();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [passwordFocused, setPasswordFocused] = useState(false);
  const validation = isSignup
    ? signupErrors(name, email, password, confirm)
    : loginErrors(email, password);
  const errorFor = (key: Field) => form.errors[key] ?? (touched[key] ? validation[key] : undefined);
  const blur = (key: Field) => setTouched((current) => ({ ...current, [key]: true }));
  const submit = () => {
    if (!form.validate(validation)) return;
    void form.run(
      async (signal) => {
        const challenge = isSignup
          ? await auth.signup(name, email, password, signal)
          : await auth.login(email, password, signal);
        if (!voice.isCurrent() || signal.aborted) return;
        setPassword('');
        setConfirm('');
        void haptics.success(settings.haptics);
        router.push({ pathname: '/auth/otp', params: { ...challenge, purpose: mode } });
      },
      isSignup
        ? 'Unable to create your account. Please try again.'
        : 'Unable to log in. Please try again.',
    );
  };
  return (
    <AuthLayout>
      <AuthHeader
        eyebrow={isSignup ? 'YOUR FIRST STEP' : 'WELCOME BACK'}
        title={isSignup ? 'Create your account' : 'Good to see you again.'}
        description={
          isSignup
            ? 'A little setup. More independence.'
            : 'Log in to your voice-guided currency assistant.'
        }
      />
      {isSignup && <AuthSteps active={0} />}
      <AuthCard>
        {isSignup && (
          <AuthField
            label={t('name')}
            placeholder="Your full name"
            value={name}
            inputRef={(node) => {
              form.register('name', node);
            }}
            error={errorFor('name')}
            onChangeText={(value) => {
              setName(value);
              form.clearField('name');
            }}
            onBlur={() => blur('name')}
            onFocus={() => form.instruct('name', voiceStrings.name)}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => form.focus('email')}
            editable={!form.busy}
          />
        )}
        <AuthField
          label={t('email')}
          placeholder="you@example.com"
          value={email}
          inputRef={(node) => {
            form.register('email', node);
          }}
          error={errorFor('email')}
          onChangeText={(value) => {
            setEmail(value);
            form.clearField('email');
          }}
          onBlur={() => blur('email')}
          onFocus={() =>
            form.instruct(
              'email',
              isSignup ? voiceStrings.email : 'Enter your account email address.',
            )
          }
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => form.focus('password')}
          editable={!form.busy}
        />
        <AuthField
          password
          label={t('password')}
          placeholder={isSignup ? 'Create a password' : 'Your password'}
          value={password}
          inputRef={(node) => {
            form.register('password', node);
          }}
          error={errorFor('password')}
          onChangeText={(value) => {
            setPassword(value);
            form.clearField('password');
          }}
          onBlur={() => {
            blur('password');
            setPasswordFocused(false);
          }}
          onFocus={() => {
            setPasswordFocused(true);
            form.instruct(
              'password',
              isSignup ? voiceStrings.password : voiceStrings.loginPassword,
            );
          }}
          autoComplete={isSignup ? 'new-password' : 'current-password'}
          textContentType={isSignup ? 'newPassword' : 'password'}
          returnKeyType={isSignup ? 'next' : 'done'}
          submitBehavior="submit"
          onSubmitEditing={() => (isSignup ? form.focus('confirm') : submit())}
          editable={!form.busy}
        />
        {isSignup && (
          <PasswordGuide
            value={password}
            confirm={confirm}
            voice={voice}
            focused={passwordFocused}
          />
        )}
        {isSignup && (
          <AuthField
            password
            label={t('confirmPassword')}
            placeholder="Re-enter your password"
            value={confirm}
            inputRef={(node) => {
              form.register('confirm', node);
            }}
            error={errorFor('confirm')}
            onChangeText={(value) => {
              setConfirm(value);
              form.clearField('confirm');
            }}
            onBlur={() => blur('confirm')}
            onFocus={() => form.instruct('confirm', voiceStrings.confirm)}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={submit}
            editable={!form.busy}
          />
        )}
        {!isSignup && (
          <AuthLink
            label="Forgot password?"
            disabled={form.busy}
            onPress={() => router.push('/auth/forgot-password')}
          />
        )}
        <AuthNotice text={form.error} />
        <AuthButton
          label={form.busy ? 'Sending verification code…' : isSignup ? 'Create account' : 'Log in'}
          busy={form.busy}
          onPress={submit}
          hint="Validates your details, then sends a six digit email verification code"
        />
        <Text style={{ color: authTheme.muted, textAlign: 'center', fontSize: 12, lineHeight: 19 }}>
          Your email is verified before you enter the app.
        </Text>
      </AuthCard>
      <AuthLink
        label={
          isSignup ? 'Already have an account? Log in' : 'New to CurrencyAI? Create an account'
        }
        disabled={form.busy}
        onPress={() => router.replace(isSignup ? '/auth/login' : '/auth/signup')}
      />
      <RepeatInstruction voice={voice} />
    </AuthLayout>
  );
}
