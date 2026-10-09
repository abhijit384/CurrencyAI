import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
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
import { apiRequest } from '@/api/client';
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
  const [deletionBusy, setDeletionBusy] = useState(false);
  const [deletionChallenge, setDeletionChallenge] = useState<{ challengeId: string; emailHint: string; expiresInSeconds: number } | null>(null);
  const [deletionCode, setDeletionCode] = useState('');
  const [deletionError, setDeletionError] = useState('');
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
      voice.speak(
        'PROFILE_SAVED',
        'Your profile details have been saved.',
        'INFORMATION',
        'STATUS',
      );
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not save your profile.';
      setError(message);
      voice.error(message);
    } finally {
      setBusy(false);
    }
  };
  const sendDeletionCode = async () => {
    setDeletionBusy(true);
    setDeletionError('');
    try {
      const challenge = await apiRequest<{ challengeId: string; emailHint: string; expiresInSeconds: number }>('/auth/account/delete/request', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setDeletionChallenge(challenge);
      setDeletionCode('');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'We could not send the confirmation email.';
      setDeletionError(message);
      voice.error(message);
    } finally {
      setDeletionBusy(false);
    }
  };
  const confirmDeletion = async () => {
    if (!deletionChallenge || deletionCode.length !== 6) return;
    setDeletionBusy(true);
    setDeletionError('');
    try {
      const result = await apiRequest<{ ok: boolean }>('/auth/account/delete/confirm', {
        method: 'POST',
        body: JSON.stringify({ challengeId: deletionChallenge.challengeId, code: deletionCode }),
      });
      if (!result.ok) throw new Error('The account could not be deleted.');
      await logout();
      router.replace('/auth/welcome');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The account could not be deleted.';
      setDeletionError(message);
      voice.error(message);
    } finally {
      setDeletionBusy(false);
    }
  };
  const requestDeletionConfirmation = () => Alert.alert(
    'Delete CurrencyAI account?',
    'This permanently deletes your account and associated account data. We will first email a confirmation code to your verified email address.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Send email code', style: 'destructive', onPress: () => void sendDeletionCode() },
    ],
  );
  return (
    <Screen>
      <ScrollView>
        <GlassPanel style={styles.panel}>
          <View style={styles.identity}>
            <View
              style={[
                styles.avatar,
                {
                  borderColor: current.border,
                  backgroundColor: theme === 'light' ? '#E5F0E8' : '#17372A',
                },
              ]}
            >
              <Text style={[styles.avatarLetter, { color: current.emerald }]}>
                {(user?.name?.trim()[0] ?? 'C').toUpperCase()}
              </Text>
            </View>
            <View style={styles.identityCopy}>
              <Text style={[styles.eyebrow, { color: current.gold }]}>PERSONAL INFORMATION</Text>
              <Text accessibilityRole="header" style={[styles.name, { color: current.text }]}>
                {user?.name ?? 'CurrencyAI user'}
              </Text>
              <Text style={[styles.email, { color: current.emerald }]}>{user?.email ?? ''}</Text>
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: current.border }]} />
          <Text style={[styles.sectionNote, { color: current.textMuted }]}>
            Keep your details current for secure sign-in and account recovery.
          </Text>
          <Text style={[styles.note, { color: current.textMuted }]}>
            Complete your date of birth and unique Indian mobile number to sign in. Email
            verification protects sign-in; we do not send phone verification codes.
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
          {!!error && (
            <Text accessibilityRole="alert" style={[styles.error, { color: current.danger }]}>
              {error}
            </Text>
          )}
          {!!notice && (
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.notice, { color: current.emerald }]}
            >
              {notice}
            </Text>
          )}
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
          <View style={[styles.deleteAccount, { borderColor: current.danger }]}>
            <Text style={[styles.deleteTitle, { color: current.danger }]}>Delete account</Text>
            <Text style={[styles.sectionNote, { color: current.textMuted }]}>Account deletion requires a confirmation code sent to your verified email. This action cannot be undone.</Text>
            {!deletionChallenge ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Request account deletion confirmation code"
                accessibilityState={{ disabled: deletionBusy, busy: deletionBusy }}
                disabled={deletionBusy}
                onPress={requestDeletionConfirmation}
                style={({ pressed }) => [styles.deleteButton, { borderColor: current.danger, opacity: pressed ? 0.78 : 1 }]}
              >
                <Text style={[styles.deleteButtonText, { color: current.danger }]}>{deletionBusy ? 'Sending confirmation…' : 'Request account deletion'}</Text>
              </Pressable>
            ) : (
              <View style={styles.deleteConfirm}>
                <Text style={[styles.sectionNote, { color: current.textMuted }]}>Enter the six-digit code sent to {deletionChallenge.emailHint}. It expires in {Math.ceil(deletionChallenge.expiresInSeconds / 60)} minutes.</Text>
                <TextInput
                  accessibilityLabel="Account deletion email code"
                  accessibilityHint="Enter the six-digit code sent to your verified email."
                  autoComplete="one-time-code"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={deletionCode}
                  onChangeText={(value) => setDeletionCode(value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit email code"
                  placeholderTextColor={current.textMuted}
                  style={[styles.deleteCode, { color: current.text, borderColor: current.border, backgroundColor: theme === 'light' ? '#F3F7F3' : 'rgba(3,12,8,0.55)' }]}
                />
                <DepthButton disabled={deletionBusy || deletionCode.length !== 6} accessibilityState={{ disabled: deletionBusy || deletionCode.length !== 6, busy: deletionBusy }} onPress={() => void confirmDeletion()}>{deletionBusy ? 'Deleting account…' : 'Confirm permanent deletion'}</DepthButton>
                <Pressable accessibilityRole="button" disabled={deletionBusy} onPress={() => { setDeletionChallenge(null); setDeletionCode(''); setDeletionError(''); }}><Text style={[styles.deleteCancel, { color: current.textMuted }]}>Cancel</Text></Pressable>
              </View>
            )}
            {!!deletionError && <Text accessibilityRole="alert" style={[styles.error, { color: current.danger }]}>{deletionError}</Text>}
          </View>
          <RepeatInstruction voice={voice} />
        </GlassPanel>
      </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  panel: { gap: spacing.md },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { fontSize: 28, fontWeight: '800' },
  identityCopy: { flex: 1, gap: 3 },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  divider: { height: StyleSheet.hairlineWidth, width: '100%' },
  sectionNote: { fontSize: 14, lineHeight: 20 },
  name: { fontSize: 30, fontWeight: '900' },
  email: { fontSize: 14 },
  note: { fontSize: 17 },
  error: { fontSize: 16 },
  notice: { fontSize: 16 },
  deleteAccount: { gap: 12, borderWidth: 1, borderRadius: 18, padding: 16, marginTop: spacing.sm },
  deleteTitle: { fontSize: 19, fontWeight: '800' },
  deleteButton: { minHeight: 48, padding: 12, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  deleteButtonText: { fontSize: 15, fontWeight: '800' },
  deleteConfirm: { gap: 12 },
  deleteCode: { minHeight: 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 18, letterSpacing: 4 },
  deleteCancel: { paddingVertical: 8, textAlign: 'center', fontWeight: '700' },
});
