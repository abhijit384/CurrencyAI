export type VoiceCommandRoute =
  | '/scan/camera'
  | '/(tabs)/home'
  | '/(tabs)/history'
  | '/(tabs)/profile'
  | '/(tabs)/settings'
  | '/customer-care';

export function parseVoiceCommand(transcript: string): VoiceCommandRoute | null {
  const command = transcript
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\b(?:please|page|screen)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:open|go to|navigate to|take me to|show me)\s+/, '')
    .trim();

  if (/^(?:scan currency|scan a note|scan note|start scan|scanner)$/.test(command))
    return '/scan/camera';
  if (/^(?:home|dashboard)$/.test(command)) return '/(tabs)/home';
  if (/^(?:history|scan history)$/.test(command)) return '/(tabs)/history';
  if (/^profile$/.test(command)) return '/(tabs)/profile';
  if (/^(?:settings|accessibility settings)$/.test(command)) return '/(tabs)/settings';
  if (/^(?:customer care|help|help and support|support)$/.test(command)) return '/customer-care';
  return null;
}
