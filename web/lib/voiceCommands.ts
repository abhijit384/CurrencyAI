export type WebVoiceRoute = '/scan' | '/dashboard' | '/history' | '/profile' | '/settings' | '/customer-care';

export function parseWebVoiceCommand(transcript: string): WebVoiceRoute | null {
  const command = transcript
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\b(?:please|page|screen)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:open|go to|navigate to|take me to|show me)\s+/, '')
    .trim();
  if (/^(?:scan currency|scan a note|scan note|start scan|scanner)$/.test(command)) return '/scan';
  if (/^(?:home|dashboard)$/.test(command)) return '/dashboard';
  if (/^(?:history|scan history)$/.test(command)) return '/history';
  if (/^profile$/.test(command)) return '/profile';
  if (/^(?:settings|accessibility settings)$/.test(command)) return '/settings';
  if (/^(?:customer care|help|help and support|support)$/.test(command)) return '/customer-care';
  return null;
}
