import { useRef, useState } from 'react';
import { View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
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
import { authPalette } from '@/theme';
import { loginErrors, normalizeIndianPhone, signupErrors, type Field } from '@/auth/validation';
import { useAuthForm } from '@/auth/useAuthForm';
import { ApiError } from '@/api/client';

export default function AccountFormScreen({ mode }: { mode: 'signup' | 'login' }) {
  const isSignup = mode === 'signup';
  const voice = useScreenVoice(mode, isSignup ? voiceStrings.signup : voiceStrings.login);
  const form = useAuthForm(voice);
  const auth = useAuth();
  const { settings, t, theme } = useSettings();
  const currentTheme = authPalette(theme);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [profileRequired, setProfileRequired] = useState<('phoneNumber' | 'dateOfBirth')[]>([]);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<'google' | 'microsoft' | null>(null);
  const oauthLock = useRef(false);
  const [oauthError, setOauthError] = useState('');
  const validation = isSignup
    ? signupErrors(name, email, password, confirm, phoneNumber, dateOfBirth)
    : loginErrors(email, password, phoneNumber, dateOfBirth, profileRequired);
  const errorFor = (key: Field) => form.errors[key] ?? (touched[key] ? validation[key] : undefined);
  const blur = (key: Field) => setTouched((current) => ({ ...current, [key]: true }));
  const submit = () => {
    if (!form.validate(validation)) return;
    void form.run(
      async (signal) => {
        let challenge;
        try {
          challenge = isSignup
            ? await auth.signup(
                name,
                email,
                password,
                normalizeIndianPhone(phoneNumber),
                dateOfBirth,
                signal,
              )
            : await auth.login(
                email,
                password,
                profileRequired.includes('phoneNumber')
                  ? normalizeIndianPhone(phoneNumber)
                  : undefined,
                profileRequired.includes('dateOfBirth') ? dateOfBirth : undefined,
                signal,
              );
        } catch (error) {
          if (
            !isSignup &&
            error instanceof ApiError &&
            error.serverCode === 'PROFILE_DETAILS_REQUIRED'
          ) {
            const details = error.details as { details?: { missingFields?: unknown } } | undefined;
            const missing = details?.details?.missingFields;
            setProfileRequired(
              Array.isArray(missing)
                ? missing.filter(
                    (field): field is 'phoneNumber' | 'dateOfBirth' =>
                      field === 'phoneNumber' || field === 'dateOfBirth',
                  )
                : ['phoneNumber', 'dateOfBirth'],
            );
            return;
          }
          throw error;
        }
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
  const launchOAuth = async (provider: 'google' | 'microsoft') => {
    if (oauthLock.current) return;
    oauthLock.current = true;
    setOauthBusy(provider);
    setOauthError('');
    try {
      const base = String(
        Constants.expoConfig?.extra?.apiBaseUrl ?? 'https://currencyai-5lac.onrender.com',
      ).replace(/\/$/, '');
      const start = `${base}/auth/oauth/${provider}/start?client=mobile`;
      await WebBrowser.openAuthSessionAsync(start, 'currencyai://auth/callback');
      // Expo Router receives the currencyai://auth/callback redirect and exchanges its one-time code.
    } catch {
      setOauthError('Could not open secure sign-in. Try again or use email.');
    } finally {
      oauthLock.current = false;
      setOauthBusy(null);
    }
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
        <View style={{ gap: 10, marginBottom: 16 }}>
          {(['google', 'microsoft'] as const).map((provider) => (
            <AuthButton
              key={provider}
              label={
                oauthBusy === provider
                  ? `Opening ${provider === 'google' ? 'Google' : 'Microsoft'}…`
                  : `Continue with ${provider === 'google' ? 'Google' : 'Microsoft'}`
              }
              secondary
              socialProvider={provider}
              busy={oauthBusy === provider}
              disabled={form.busy || oauthBusy !== null}
              onPress={() => void launchOAuth(provider)}
              hint={`Opens ${provider === 'google' ? 'Google' : 'Microsoft'} sign-in, then returns securely to CurrencyAI.`}
            />
          ))}
          <Text
            accessibilityRole="text"
            style={{ color: currentTheme.muted, textAlign: 'center', paddingVertical: 4 }}
          >
            Or continue with email
          </Text>
          {!!oauthError && (
            <Text accessibilityRole="alert" style={{ color: currentTheme.danger }}>
              {oauthError}
            </Text>
          )}
        </View>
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
            onSubmitEditing={() => form.focus('phoneNumber')}
            editable={!form.busy}
          />
        )}
        {(isSignup || profileRequired.length > 0) && (
          <>
            {!isSignup && (
              <AuthNotice text="Add the missing profile detail(s) once to complete your existing account. No phone verification code will be sent." />
            )}
            {(isSignup || profileRequired.includes('phoneNumber')) && (
              <>
                <AuthField
                  label="Indian mobile number"
                  placeholder="+91 9876543210"
                  value={phoneNumber}
                  inputRef={(node) => form.register('phoneNumber', node)}
                  error={errorFor('phoneNumber')}
                  onChangeText={(value) => {
                    setPhoneNumber(value);
                    form.clearField('phoneNumber');
                  }}
                  onBlur={() => blur('phoneNumber')}
                  onFocus={() =>
                    form.instruct(
                      'phoneNumber',
                      'Enter your Indian mobile number. We will not send a phone verification code.',
                    )
                  }
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  maxLength={16}
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => form.focus('dateOfBirth')}
                  editable={!form.busy}
                />
              </>
            )}
            {(isSignup || profileRequired.includes('dateOfBirth')) && (
              <>
                <AuthField
                  label="Date of birth"
                  placeholder="YYYY-MM-DD"
                  value={dateOfBirth}
                  inputRef={(node) => form.register('dateOfBirth', node)}
                  error={errorFor('dateOfBirth')}
                  onChangeText={(value) => {
                    setDateOfBirth(value);
                    form.clearField('dateOfBirth');
                  }}
                  onBlur={() => blur('dateOfBirth')}
                  onFocus={() =>
                    form.instruct(
                      'dateOfBirth',
                      'Enter your date of birth using year, month, and day.',
                    )
                  }
                  keyboardType="numbers-and-punctuation"
                  maxLength={10}
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => form.focus(isSignup ? 'email' : 'password')}
                  editable={!form.busy}
                />
              </>
            )}
          </>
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
          hint="Validates your details, then sends a six digit email verification code. No phone verification code is sent."
        />
        <Text
          style={{ color: currentTheme.muted, textAlign: 'center', fontSize: 12, lineHeight: 19 }}
        >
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
