'use client';
import { useRouter } from 'next/navigation';
import { useWebVoice } from './WebVoiceGuidanceProvider';
import { BrowserVoiceInput } from './BrowserVoiceInput';
import { parseWebVoiceCommand } from '@/lib/voiceCommands';

export function VoiceCommandButton() {
  const router = useRouter();
  const { announceStep } = useWebVoice();
  return (
    <BrowserVoiceInput
      label="Voice"
      accessibilityLabel="Voice navigation"
      compact
      onTranscript={(transcript) => {
        const destination = parseWebVoiceCommand(transcript);
        if (!destination) {
          const hint = 'Command not recognized. Say open scan currency, home, history, profile, settings, or customer care.';
          announceStep(hint, `voice-command-${Date.now()}`);
          return hint;
        }
        router.push(destination);
        return `Opening ${destination.replace('-', ' ')}.`;
      }}
    />
  );
}
