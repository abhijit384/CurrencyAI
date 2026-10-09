import type { Href } from 'expo-router';
import { voiceRouter } from '@/accessibility/voiceNavigation';
import { parseVoiceCommand } from '@/accessibility/voiceCommands';
import { VoiceInputButton } from './VoiceInputButton';

export function VoiceCommandButton() {
  return (
    <VoiceInputButton
      label="Voice"
      accessibilityLabel="Voice navigation"
      compact
      onTranscript={(transcript) => {
        const destination = parseVoiceCommand(transcript);
        if (!destination)
          return 'Command not recognized. Say open scan currency, home, history, profile, settings, or customer care.';
        voiceRouter.push(destination as Href);
        return `Opening ${destination === '/scan/camera' ? 'scan currency' : destination.replace('/(tabs)/', '').replace('-', ' ')}.`;
      }}
    />
  );
}
