import { describe, expect, it } from 'vitest';
import { localizeNarration } from '../src/i18n/narration';
import { translateUiText } from '../src/i18n/translateUiText';

describe('Hindi and Bengali mobile localization', () => {
  it('localizes scan guidance and common result controls', () => {
    expect(translateUiText('Analyze image', 'hi')).toBe('चित्र जाँचें');
    expect(translateUiText('Analyze image', 'bn')).toBe('ছবি বিশ্লেষণ করুন');
  });

  it('localizes the account greeting while preserving the user first name', () => {
    expect(localizeNarration('Good morning, Abhijit. CurrencyAI Home.', 'hi')).toContain('सुप्रभात, Abhijit.');
    expect(localizeNarration('Good evening, Abhijit. CurrencyAI Home.', 'bn')).toContain('শুভ সন্ধ্যা, Abhijit.');
  });

  it('keeps the source language intact when English is selected', () => {
    expect(localizeNarration('Good evening, Abhijit.', 'en')).toBe('Good evening, Abhijit.');
  });
});
