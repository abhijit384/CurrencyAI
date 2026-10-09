'use client';
import { useRouter, usePathname } from 'next/navigation';
import { useWebVoice } from './WebVoiceGuidanceProvider';
import { BrowserVoiceInput } from './BrowserVoiceInput';
import { parseWebVoiceIntent, queueWebVoiceAction, routeForVoiceAction } from '@/lib/voiceCommands';
import { localizeWebText } from '@/lib/localization';
import { usePreferences } from '@/hooks/usePreferences';

export function VoiceCommandButton() {
  const router = useRouter();
  const route = usePathname();
  const { announceStep, repeat } = useWebVoice();
  const { preferences, update } = usePreferences();
  return (
    <BrowserVoiceInput
      label="Voice"
      accessibilityLabel="Voice navigation"
      compact
      language={preferences.language}
      onTranscript={(transcript) => {
        const intent = parseWebVoiceIntent(transcript);
        if (!intent) {
          const hint = localizeWebText('Command not recognized. Try scan currency, capture, analyze, history, profile, settings, or customer care.', preferences.language);
          announceStep(hint, `voice-command-${Date.now()}`);
          return hint;
        }
        if (intent.type === 'navigate') {
          router.push(intent.route);
          return localizeWebText('Opening the requested page.', preferences.language);
        }
        if (intent.action === 'read-screen') { repeat(); return ''; }
        if (intent.action === 'go-back') { router.back(); return localizeWebText('Going back.', preferences.language); }
        if (intent.action === 'enable-voice-guidance') { update({ voice: true }); return localizeWebText('Voice guidance is on.', preferences.language); }
        if (intent.action === 'disable-voice-guidance') { update({ voice: false }); return ''; }
        if (intent.action === 'set-language-english' || intent.action === 'set-language-hindi' || intent.action === 'set-language-bengali') {
          const language = intent.action === 'set-language-hindi' ? 'hi' : intent.action === 'set-language-bengali' ? 'bn' : 'en';
          update({ language });
          return language === 'hi' ? 'भाषा हिंदी में बदल गई है।' : language === 'bn' ? 'ভাষা বাংলায় বদলে গেছে।' : 'Language changed to English.';
        }
        const target = routeForVoiceAction(intent.action);
        if (target && target !== route) {
          queueWebVoiceAction(intent.action);
          router.push(target);
          return localizeWebText('Opening the requested page. I will continue your command when it is ready.', preferences.language);
        }
        if (target) {
          window.dispatchEvent(new CustomEvent('currencyai-voice-action', { detail: { action: intent.action } }));
          return localizeWebText('I am doing that now.', preferences.language);
        }
        return localizeWebText('This command is not available on this page.', preferences.language);
      }}
    />
  );
}
