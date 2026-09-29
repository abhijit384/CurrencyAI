import * as Speech from 'expo-speech';
import type { Language } from '@/i18n/translations';
const languageCodes: Record<Language, string> = { en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN' };
export class VoiceAssistantService {
  private last = ''; private language: Language = 'en'; private rate = 0.9;
  speak(text: string) { Speech.stop(); this.last = text; Speech.speak(text, { language: languageCodes[this.language], rate: this.rate }); }
  stop() { Speech.stop(); } repeatLast() { if (this.last) this.speak(this.last); }
  announceScreen(text: string) { this.speak(text); } announceError(text: string) { this.speak(text); } announceSuccess(text: string) { this.speak(text); }
  setLanguage(value: Language) { this.language = value; } setRate(value: number) { this.rate = Math.max(0.5, Math.min(value, 1.5)); }
}
export const voiceAssistant = new VoiceAssistantService();
