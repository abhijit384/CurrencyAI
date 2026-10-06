'use client';
import { useWebVoice } from './WebVoiceGuidanceProvider';
import { Icon } from './Icon';
export function HearIphoneGuide() {
  const { speak } = useWebVoice();
  return (
    <button className="button secondary" type="button" onClick={() => speak(
      'To add CurrencyAI to your iPhone Home Screen: open this website in Safari, tap Share, choose Add to Home Screen, keep the name CurrencyAI, then tap Add.',
      'iphone-install-instructions',
      true,
    )}>
      <Icon name="voice" /> Hear iPhone setup instructions
    </button>
  );
}
