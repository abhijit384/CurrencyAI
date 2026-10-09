import { describe, expect, it } from 'vitest';
import { restoreVoicePreference, shouldAskVoiceConsent } from '../src/accessibility/voiceConsent';

describe('spoken-guidance consent', () => {
  it('asks existing installs once because their previous default was not consent', () => {
    expect(restoreVoicePreference({ voiceGuidance: true })).toEqual({
      voiceGuidance: false,
      voiceConsent: 'pending',
    });
  });
  it('preserves a saved explicit enabled or disabled choice', () => {
    expect(restoreVoicePreference({ voiceGuidance: true, voiceConsent: 'enabled' })).toEqual({
      voiceGuidance: true,
      voiceConsent: 'enabled',
    });
    expect(restoreVoicePreference({ voiceGuidance: false, voiceConsent: 'disabled' })).toEqual({
      voiceGuidance: false,
      voiceConsent: 'disabled',
    });
  });
  it('asks only after settings and an authenticated non-auth screen are ready', () => {
    expect(shouldAskVoiceConsent({ hydrated: false, authenticated: true, voiceConsent: 'pending', route: '/(tabs)/home' })).toBe(false);
    expect(shouldAskVoiceConsent({ hydrated: true, authenticated: false, voiceConsent: 'pending', route: '/(tabs)/home' })).toBe(false);
    expect(shouldAskVoiceConsent({ hydrated: true, authenticated: true, voiceConsent: 'pending', route: '/auth/login' })).toBe(false);
    expect(shouldAskVoiceConsent({ hydrated: true, authenticated: true, voiceConsent: 'pending', route: '/(tabs)/home' })).toBe(true);
  });
});
