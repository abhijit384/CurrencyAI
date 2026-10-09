export type VoiceConsent = 'pending' | 'enabled' | 'disabled';

export function restoreVoicePreference(stored: unknown): {
  voiceGuidance: boolean;
  voiceConsent: VoiceConsent;
} {
  if (!stored || typeof stored !== 'object')
    return { voiceGuidance: false, voiceConsent: 'pending' };

  const value = stored as Record<string, unknown>;
  if (value.voiceConsent === 'enabled' || value.voiceConsent === 'disabled') {
    return {
      voiceGuidance: value.voiceConsent === 'enabled' && value.voiceGuidance === true,
      voiceConsent: value.voiceConsent,
    };
  }

  // Existing installs had speech enabled by default. That wasn't an explicit
  // choice, so ask once before speaking after an upgrade.
  return { voiceGuidance: false, voiceConsent: 'pending' };
}

export function shouldAskVoiceConsent(input: {
  hydrated: boolean;
  authenticated: boolean;
  voiceConsent: VoiceConsent;
  route: string;
}) {
  return input.hydrated && input.authenticated && input.voiceConsent === 'pending' && !input.route.startsWith('/auth/');
}
