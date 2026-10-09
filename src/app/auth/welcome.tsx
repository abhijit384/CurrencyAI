import { View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { voiceRouter as router } from '@/accessibility/voiceNavigation';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import {
  AuthRepeat as RepeatInstruction,
  AuthButton,
  AuthHeader,
  AuthHero,
  AuthLayout,
} from '@/components/auth/AuthUI';
import { authTheme as a } from '@/theme';
export default function Welcome() {
  const voice = useScreenVoice('welcome', voiceStrings.welcome);
  return (
    <AuthLayout back={false}>
      <AuthHero />
      <AuthHeader
        eyebrow="AI-POWERED CURRENCY ASSISTANCE"
        title={'See value.\nFeel independent.'}
        description="Identify supported Indian currency notes with voice-guided AI assistance."
      />
      <View style={{ gap: 16, marginTop: 8 }}>
        <AuthButton label="Create account" onPress={() => router.push('/auth/signup')} />
        <AuthButton label="Log in" secondary onPress={() => router.push('/auth/login')} />
        <AuthButton label="Customer care" secondary onPress={() => router.push('/customer-care' as never)} />
      </View>
      <Text style={{ color: a.muted, fontSize: 12, lineHeight: 20, textAlign: 'center' }}>
        Secure email verification · Accessibility-first
      </Text>
      <RepeatInstruction voice={voice} />
    </AuthLayout>
  );
}
