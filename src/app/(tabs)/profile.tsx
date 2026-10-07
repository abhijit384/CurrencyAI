import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { DepthButton, GlassPanel, Screen } from '@/components/ui';
import { AuthField } from '@/components/auth/AuthUI';
import { useAuth } from '@/contexts/AuthContext';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import { RepeatInstruction } from '@/accessibility/VoiceControls';
import { voiceRouter as router } from '@/accessibility/voiceNavigation';
import { palette, spacing } from '@/theme';
import { useSettings } from '@/contexts/SettingsContext';
import { isValidDateOfBirth, isValidIndianPhone, normalizeIndianPhone } from '@/auth/validation';
export default function Profile() {
  const { user, logout, updateProfile } = useAuth();
  const { theme } = useSettings();
  const current = palette(theme);
  const voice = useScreenVoice('profile', voiceStrings.profile);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber ?? '');
  const [dateOfBirth, setDateOfBirth] = useState(user?.dateOfBirth ?? '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const saveProfile = async () => {
    setError('');
    setNotice('');
    if (name.trim().length < 2 || name.trim().length > 80) {
      setError('Enter a name between 2 and 80 characters.');
      return;
    }
    if (!isValidIndianPhone(phoneNumber) || !isValidDateOfBirth(dateOfBirth)) {
      setError('Enter a valid Indian mobile number and date of birth.');
      return;
    }
    setBusy(true);
    try {
      await updateProfile(name, normalizeIndianPhone(phoneNumber), dateOfBirth);
      setNotice('Profile details saved. No phone verification code was sent.');
      voice.speak('PROFILE_SAVED', 'Your profile details have been saved.', 'INFORMATION', 'STATUS');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not save your profile.';
      setError(message);
      voice.error(message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen>
      <ScrollView>
        <GlassPanel style={styles.panel}>
          <Text accessibilityRole="header" style={[styles.name, { color: current.text }]}>
            {user?.name ?? 'CurrencyAI user'}
          </Text>
          <Text style={[styles.email, { color: current.emerald }]}>{user?.email ?? ''}</Text>
          <Text style={[styles.note, { color: current.textMuted }]}>
            Complete your date of birth and unique Indian mobile number to sign in. Email verification protects sign-in; we do not send phone verification codes.
          </Text>
          <AuthField
            label="Full name"
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            editable={!busy}
          />
          <AuthField
            label="Indian mobile number"
            placeholder="+91 9876543210"
            value={phoneNumber}
            onChangeText={setPhoneNumber}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            editable={!busy}
          />
          <AuthField
            label="Date of birth"
            placeholder="YYYY-MM-DD"
            value={dateOfBirth}
            onChangeText={setDateOfBirth}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            editable={!busy}
          />
          {!!error && <Text accessibilityRole="alert" style={[styles.error, { color: current.danger }]}>{error}</Text>}
          {!!notice && <Text accessibilityLiveRegion="polite" style={[styles.notice, { color: current.emerald }]}>{notice}</Text>}
          <DepthButton disabled={busy} onPress={() => void saveProfile()}>
            {busy ? 'Saving…' : 'Save profile details'}
          </DepthButton>
          <DepthButton
            accessibilityLabel="Log out of CurrencyAI"
            accessibilityHint="Signs you out and returns to the welcome screen"
            accessibilityState={{ disabled: busy, busy }}
            disabled={busy}
            onPress={async () => {
              setBusy(true);
              voice.stop();
              try {
                await logout();
                router.replace('/auth/welcome');
              } catch {
                setBusy(false);
                voice.error('Unable to log out. Please try again.');
              }
            }}
          >
            Log out
          </DepthButton>
          <RepeatInstruction voice={voice} />
        </GlassPanel>
      </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  panel: { gap: spacing.md },
  name: { fontSize: 30, fontWeight: '900' },
  email: { fontSize: 18 },
  note: { fontSize: 17 },
  error: { fontSize: 16 },
  notice: { fontSize: 16 },
});
