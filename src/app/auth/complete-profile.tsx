import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { useLocalSearchParams } from 'expo-router';
import { voiceRouter as router } from '@/accessibility/voiceNavigation';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import { useAuthForm } from '@/auth/useAuthForm';
import { isValidDateOfBirth, isValidIndianPhone, normalizeIndianPhone } from '@/auth/validation';
import { missingProfileFields } from '@/auth/profileCompletion';
import {
  AuthButton,
  AuthCard,
  AuthField,
  AuthHeader,
  AuthLayout,
  AuthLink,
  AuthNotice,
  AuthRepeat,
} from '@/components/auth/AuthUI';
import { useAuth } from '@/contexts/AuthContext';
import { authTheme as a } from '@/theme';

export default function CompleteProfileScreen() {
  const params = useLocalSearchParams<{ firstLogin?: string }>();
  const auth = useAuth();
  const voice = useScreenVoice('profile-completion', voiceStrings.profileCompletion);
  const form = useAuthForm(voice);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const missing = useMemo(() => missingProfileFields(auth.user), [auth.user]);
  const missingSet = new Set(missing);
  const firstLogin = params.firstLogin === '1';

  useEffect(() => {
    if (auth.loading) return;
    if (!auth.user) {
      router.replace('/auth/welcome');
      return;
    }
    if (missing.length === 0) {
      router.replace(firstLogin ? '/auth/accessibility' : '/(tabs)/home');
    }
  }, [auth.loading, auth.user, missing.length, firstLogin]);

  const submit = () => {
    if (!auth.user || missing.length === 0) return;
    const errors = {
      ...(missingSet.has('phoneNumber') && !isValidIndianPhone(phoneNumber)
        ? { phoneNumber: 'Enter a valid Indian mobile number beginning with 6, 7, 8, or 9.' }
        : {}),
      ...(missingSet.has('dateOfBirth') && !isValidDateOfBirth(dateOfBirth)
        ? { dateOfBirth: 'Enter a valid date of birth that is not in the future, in YYYY-MM-DD format.' }
        : {}),
    };
    if (!form.validate(errors)) return;

    void form.run(async (signal) => {
      const currentUser = auth.user!;
      const phone = missingSet.has('phoneNumber')
        ? normalizeIndianPhone(phoneNumber)
        : currentUser.phoneNumber!;
      const dob = missingSet.has('dateOfBirth') ? dateOfBirth : currentUser.dateOfBirth!;
      await auth.updateProfile(currentUser.name, phone, dob, signal);
      if (!voice.isCurrent() || signal.aborted) return;
      router.replace(firstLogin ? '/auth/accessibility' : '/(tabs)/home');
    }, 'We could not save your profile details. Check that the mobile number is not already in use and try again.');
  };

  if (auth.loading || !auth.user) {
    return (
      <AuthLayout back={false}>
        <AuthHeader
          eyebrow="REQUIRED PROFILE DETAILS"
          title="One step before CurrencyAI."
          description="Checking your secure account details."
        />
        <AuthCard>
          <ActivityIndicator color={a.emerald} />
          <Text accessibilityLiveRegion="polite" style={{ color: a.text, textAlign: 'center' }}>
            Preparing your required profile details…
          </Text>
        </AuthCard>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout back={false}>
      <AuthHeader
        eyebrow="REQUIRED PROFILE DETAILS"
        title="One step before CurrencyAI."
        description="Complete the missing details to continue. We use email verification for sign-in and never send a phone verification code."
      />
      <AuthCard>
        {missingSet.has('phoneNumber') && (
          <AuthField
            label="Indian mobile number"
            placeholder="+91 9876543210"
            value={phoneNumber}
            onChangeText={(value) => {
              setPhoneNumber(value);
              form.clearField('phoneNumber');
            }}
            inputRef={(node) => form.register('phoneNumber', node)}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            error={form.errors.phoneNumber}
            editable={!form.busy}
            onFocus={() => form.instruct('phoneNumber', 'Enter a unique Indian mobile number. No phone verification code will be sent.')}
          />
        )}
        {missingSet.has('dateOfBirth') && (
          <AuthField
            label="Date of birth"
            placeholder="YYYY-MM-DD"
            value={dateOfBirth}
            onChangeText={(value) => {
              setDateOfBirth(value);
              form.clearField('dateOfBirth');
            }}
            inputRef={(node) => form.register('dateOfBirth', node)}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            error={form.errors.dateOfBirth}
            editable={!form.busy}
            onFocus={() => form.instruct('dateOfBirth', 'Enter your date of birth as year, month, and day.')}
          />
        )}
        <AuthNotice text={form.error} />
        <AuthButton
          label={form.busy ? 'Saving profile details…' : 'Save and continue'}
          busy={form.busy}
          disabled={missing.length === 0}
          onPress={submit}
        />
        <AuthLink
          label="Log out"
          disabled={form.busy}
          onPress={() => void auth.logout().then(() => router.replace('/auth/welcome'))}
        />
      </AuthCard>
      <AuthRepeat voice={voice} />
    </AuthLayout>
  );
}
