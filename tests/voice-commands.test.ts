import { describe, expect, it } from 'vitest';
import { parseVoiceCommand, parseVoiceIntent } from '../src/accessibility/voiceCommands';

describe('mobile voice navigation commands', () => {
  it.each([
    ['open scan currency', '/scan/camera'],
    ['please open scan currency page', '/scan/camera'],
    ['go to history', '/(tabs)/history'],
    ['open home', '/(tabs)/home'],
    ['show me settings', '/(tabs)/settings'],
    ['open customer care', '/customer-care'],
  ] as const)('routes %s', (transcript, route) => expect(parseVoiceCommand(transcript)).toBe(route));
  it('does not interpret unknown speech as a navigation action', () => {
    expect(parseVoiceCommand('delete my account now')).toBeNull();
  });
});

describe('mobile voice actions and language commands', () => {
  it.each([
    ['take a photo', 'capture'],
    ['analyze note', 'analyze'],
    ['turn on flash', 'toggle-flash'],
    ['delete scan history', 'request-delete-history'],
    ['हिंदी में बोलें', 'set-language-hindi'],
    ['বাংলায় বলুন', 'set-language-bengali'],
    ['ছবি তুলুন', 'capture'],
  ] as const)('recognizes %s as %s', (transcript, action) => {
    expect(parseVoiceIntent(transcript)).toEqual({ type: 'action', action });
  });

  it.each(['मत स्कैन करें', 'করবেন না স্ক্যান', 'do not capture'])('does not execute a negated command: %s', (transcript) => {
    expect(parseVoiceIntent(transcript)).toBeNull();
  });
});
