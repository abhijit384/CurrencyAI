import { usePathname } from 'expo-router';
import { executeVoiceCommand } from '@/accessibility/voiceCommandRunner';
import { VoiceInputButton } from './VoiceInputButton';

export function VoiceCommandButton() {
  const route = usePathname();
  return (
    <VoiceInputButton
      label="Voice"
      accessibilityLabel="Voice navigation"
      compact
      onTranscript={(transcript) => {
        return executeVoiceCommand(transcript, route).message;
      }}
    />
  );
}
