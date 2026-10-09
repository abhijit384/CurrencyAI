import { describe, expect, it } from 'vitest';
import { parseVoiceCommand } from '../src/accessibility/voiceCommands';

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
