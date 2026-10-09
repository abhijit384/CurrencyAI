import { describe, expect, it } from 'vitest';
import { isAndroidBrowser } from '../lib/platform';
import { parseWebVoiceCommand } from '../lib/voiceCommands';

describe('Android browser install-only experience', () => {
  it('identifies Android browsers and leaves iPhone, Mac, and PC web access available', () => {
    expect(isAndroidBrowser('Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/130')).toBe(true);
    expect(isAndroidBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe(false);
    expect(isAndroidBrowser('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)')).toBe(false);
    expect(isAndroidBrowser('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe(false);
    expect(isAndroidBrowser(null)).toBe(false);
  });
});

describe('web voice navigation commands', () => {
  it.each([
    ['open scan currency', '/scan'],
    ['open scan currency page', '/scan'],
    ['go to history', '/history'],
    ['open home', '/dashboard'],
    ['open settings', '/settings'],
    ['open customer care', '/customer-care'],
  ] as const)('routes %s', (transcript, route) => expect(parseWebVoiceCommand(transcript)).toBe(route));
  it('does not route unknown speech', () => expect(parseWebVoiceCommand('delete my account')).toBeNull());
});
