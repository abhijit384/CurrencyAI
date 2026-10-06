import { DepthButton } from '@/components/ui';
import type { useScreenVoice } from './VoiceGuidanceProvider';
export function RepeatInstruction({
  voice,
  result = false,
}: {
  voice: ReturnType<typeof useScreenVoice>;
  result?: boolean;
}) {
  return (
    <DepthButton
      accessibilityLabel={result ? 'Repeat result' : 'Repeat current instruction'}
      accessibilityHint="Reads the latest instruction for this screen only"
      onPress={voice.repeat}
    >
      {result ? 'Repeat result' : 'Repeat instruction'}
    </DepthButton>
  );
}
