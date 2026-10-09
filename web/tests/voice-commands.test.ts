import { describe, expect, it } from 'vitest';
import { localizeWebText, greetingForLanguage } from '../lib/localization';
import { parseWebVoiceIntent } from '../lib/voiceCommands';

describe('web voice commands', () => {
  it.each([
    ['scan currency', { type: 'navigate', route: '/scan' }],
    ['ছবি তুলুন', { type: 'action', action: 'capture' }],
    ['हिंदी में बोलें', { type: 'action', action: 'set-language-hindi' }],
    ['বাংলায় বলুন', { type: 'action', action: 'set-language-bengali' }],
    ['create support ticket', { type: 'action', action: 'create-support-ticket' }],
  ] as const)('recognizes %s', (transcript, intent) => {
    expect(parseWebVoiceIntent(transcript)).toEqual(intent);
  });

  it.each(['do not capture', 'না ছবি তুলুন', 'मत स्कैन करें'])('rejects negated voice actions: %s', (transcript) => {
    expect(parseWebVoiceIntent(transcript)).toBeNull();
  });
});

describe('website Hindi and Bengali localization', () => {
  it('translates common actions and preserves a personalized greeting', () => {
    expect(localizeWebText('Analyze note', 'hi')).toBe('नोट का विश्लेषण करें');
    expect(localizeWebText('Analyze note', 'bn')).toBe('নোট বিশ্লেষণ করুন');
    expect(greetingForLanguage('Abhijit', 'hi')).toContain('Abhijit');
    expect(greetingForLanguage('Abhijit', 'bn')).toContain('Abhijit');
  });
});
