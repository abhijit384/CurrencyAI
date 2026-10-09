import { localizedGuidance, type AppLanguage, localizeWebText } from './localization';

export type VoiceStatus = 'ready' | 'speaking' | 'starting' | 'awaiting-interaction' | 'unavailable';
type Guidance = { text: string; key: string; route: string; manual: boolean; greetingId?: string };
export const screenGuidance: Record<string, string> = {
  '/': 'Welcome to CurrencyAI, your accessible Indian currency assistant. You can scan one banknote, check a previous result, change your accessibility preferences, or learn how CurrencyAI works. Select Scan a Note to begin. The automated visual assessment is not a guarantee of authenticity.',
  '/scan': 'CurrencyAI scanner. Choose Use camera to open a live camera preview, Take a phone photo to use your device camera, or Upload image or document to choose a JPEG, PNG, WebP, HEIC, HEIF, or single-page PDF. Scan one note at a time. Keep the whole note visible, use even light, avoid glare, and hold the camera steady. Select Analyze note to begin the online analysis. Web scanning does not use the Android on-device recognition model.',
  '/login': 'CurrencyAI sign in. Continue with Google or Microsoft, or enter your email address and password below. Email sign-in includes a verification code sent to your email. Use Forgot password if you need to reset your password, or Create account if you are new to CurrencyAI.',
  '/signup': 'Create your CurrencyAI account. Continue with Google or Microsoft, or use email signup. Email signup asks for your name, Indian mobile number, date of birth, email address, and a password. You will verify your email before using the app. No phone verification code is sent.',
  '/verify': 'Email verification. Enter the six digit code sent to your email address. The code expires after the time shown. If you do not receive it, check your spam folder and use Resend code when available.',
  '/forgot-password': 'Password recovery. Enter your account email. CurrencyAI will email a verification code if the account can be recovered.',
  '/reset-password': 'Choose a new password and confirm it. Use a long password that you do not use on another website.',
  '/dashboard': 'Your CurrencyAI dashboard. Start a new banknote scan, review scan history, update your profile, or adjust accessibility and voice preferences. Only saved results appear in history.',
  '/history': 'Scan history. Review results you chose to save. Select a result to see its saved details. Unverified results cannot be saved as verified scans.',
  '/settings': 'CurrencyAI settings. Manage accessible display, voice guidance, motion, contrast, and text preferences.',
  '/settings/accessibility': 'Accessibility settings. Turn spoken guidance on or off, reduce motion, increase text size or interface size, and adjust contrast. Changes are saved in this browser.',
  '/customer-care': 'CurrencyAI customer care. Ask the CurrencyAI assistants by typing or using the Speak your question button. Replies are spoken when voice guidance is on. If the assistants cannot resolve your issue, they will ask you to scroll down to review and create a customer care ticket.',
  '/profile': 'Your CurrencyAI profile. Review and update your name, Indian mobile number, and date of birth. Your mobile number is unique to your account. CurrencyAI does not send phone verification codes.',
  '/technology': 'CurrencyAI technology. Learn how on-device denomination recognition and online visual security analysis contribute to a result. Results are automated visual assessments and are not guarantees of authenticity.',
  '/wearable': 'CurrencyAI Vision Clip. This page describes a planned wearable integration. It is not available for purchase or use yet.',
  '/accessibility': 'CurrencyAI accessibility information. Learn about voice guidance, readable displays, reduced motion, and accessible scanning.',
  '/privacy': 'CurrencyAI privacy information. Review what account, scan, and accessibility information is used and how to manage your account.',
  '/terms': 'CurrencyAI terms and use information. Automated results are informational and do not guarantee a banknote is genuine.',
  '/download': 'Get CurrencyAI. Android users can download the Android app. iPhone users can add CurrencyAI Web to the Home Screen using Safari. Choose the iPhone installation guide for written and visual steps.',
  '/iphone': 'CurrencyAI for iPhone. Open this website in Safari, tap the Share button, choose Add to Home Screen, then confirm Add. The new icon opens CurrencyAI Web from your Home Screen. Use the Hear iPhone setup instructions button to repeat these steps.',
  '/auth/oauth/callback': 'Completing your secure sign in. CurrencyAI is checking the one time sign in grant.',
};

function speechChunks(text: string, limit = 190) {
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [text];
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if (current && (current.length + sentence.length > limit)) {
      chunks.push(current.trim());
      current = '';
    }
    if (sentence.length > limit) {
      const words = sentence.trim().split(/\s+/);
      for (const word of words) {
        if (current && current.length + word.length + 1 > limit) {
          chunks.push(current.trim());
          current = '';
        }
        current += (current ? ' ' : '') + word;
      }
    } else current += (current ? ' ' : '') + sentence.trim();
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}
// One manager owns the browser engine. Route and request generations invalidate every late callback.
export class WebVoiceManager {
  private route = '';
  private enabled = false;
  private generation = 0;
  private seen = new Set<string>();
  private greeted = new Set<string>();
  private greeting: { id: string; text: string } | null = null;
  setGreeting(value: { id: string; text: string } | null) { this.greeting = value; }
  private current: Guidance | null = null;
  private utterance: SpeechSynthesisUtterance | null = null;
  private pending: ReturnType<typeof setTimeout> | undefined;
  private watchdog: ReturnType<typeof setTimeout> | undefined;
  private started = false;
  private starting = false;
  private blocked = false;
  private language: AppLanguage = 'en';
  constructor(private readonly notify: (status: VoiceStatus) => void = () => {}) {}
  setLanguage(language: AppLanguage) {
    if (this.language === language) return;
    const previous = this.current;
    this.language = language;
    if (previous) this.speak(localizeWebText(previous.text, language), `language:${previous.key}:${language}`, true);
    else if (this.route) this.announceScreen(this.route);
  }
  repeatCurrent() {
    if (this.current) this.speak(this.current.text, `repeat:${Date.now()}`, true, this.route);
  }
  private supported() {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof window.SpeechSynthesisUtterance === 'function'
    );
  }
  private stopEngine() {
    this.generation++;
    clearTimeout(this.pending);
    clearTimeout(this.watchdog);
    this.pending = undefined;
    this.watchdog = undefined;
    this.utterance = null;
    this.started = false;
    this.starting = false;
    if (this.supported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }
  cancel(owner?: string) {
    if (owner && owner !== this.route) return;
    this.stopEngine();
    this.current = null;
  }
  setEnabled(value: boolean) {
    if (value === this.enabled) return;
    this.enabled = value;
    this.stopEngine();
    if (value && this.current) {
      this.seen.delete(this.current.key);
      this.schedule();
    }
  }
  announceScreen(route: string) {
    if (this.route === route && this.current) return;
    if (this.route !== route) {
      this.cancel();
      this.seen.clear();
      this.route = route;
    }
    const text = localizedGuidance[this.language]?.[route] ?? localizeWebText(screenGuidance[route] ?? '', this.language);
    const greet = (route === '/' || route === '/dashboard') && this.greeting && !this.greeted.has(this.greeting.id) ? this.greeting : null;
    if (text) {
      this.speak(greet ? greet.text + '. ' + text : text, 'screen:' + route);
      if (greet && this.current) this.current.greetingId = greet.id;
    }
  }
  announceStep(text: string, key: string, owner?: string) {
    this.speak(text, 'step:' + key, false, owner);
  }
  speak(text: string, key: string, manual = false, owner?: string) {
    if (owner && owner !== this.route) return;
    if (!text || (!manual && (this.seen.has(key) || this.current?.key === key))) return;
    this.stopEngine();
    this.current = { text, key, route: this.route, manual };
    if (manual) {
      this.blocked = false;
      this.attempt();
    } else this.schedule();
  }
  private schedule() {
    if (!this.current || !this.enabled) return;
    if (!this.supported()) {
      this.notify('unavailable');
      return;
    }
    if (this.blocked) {
      this.notify('awaiting-interaction');
      return;
    }
    // Coalesce rapid route/step transitions without replaying the outgoing page.
    this.pending = setTimeout(() => this.attempt(), 100);
  }
  unlockVoice() {
    if (!this.supported()) {
      this.notify('unavailable');
      return;
    }
    try {
      window.speechSynthesis.resume();
    } catch {}
    this.blocked = false;
    if (this.current && !this.started && !this.starting && !this.seen.has(this.current.key)) {
      clearTimeout(this.pending);
      this.attempt();
    }
  }
  private attempt() {
    const guidance = this.current;
    if (!guidance || guidance.route !== this.route || (!this.enabled && !guidance.manual)) return;
    if (!this.supported()) {
      this.notify('unavailable');
      return;
    }
    this.stopEngine();
    const generation = this.generation;
    const active = () => generation === this.generation && this.current === guidance;
    const blocked = () => {
      if (!active()) return;
      this.stopEngine();
      this.blocked = true;
      this.notify('awaiting-interaction');
    };
    try {
      const voices = window.speechSynthesis.getVoices();
      const languageBase = this.language === 'hi' ? 'hi' : this.language === 'bn' ? 'bn' : 'en';
      const preferredLocale = this.language === 'hi' ? 'hi-in' : this.language === 'bn' ? 'bn-in' : 'en-in';
      const voice =
        voices.find((v) => v.lang.toLowerCase() === preferredLocale) ??
        voices.find((v) => v.lang.toLowerCase().startsWith(languageBase)) ??
        null;
      const chunks = speechChunks(guidance.text);
      let chunkIndex = 0;
      const speakNext = () => {
        if (!active()) return;
        const utterance = new window.SpeechSynthesisUtterance(chunks[chunkIndex] ?? '');
        this.utterance = utterance; // Keep each utterance alive until its chunk ends.
        this.starting = true;
        utterance.voice = voice;
        utterance.lang = voice?.lang ?? (this.language === 'hi' ? 'hi-IN' : this.language === 'bn' ? 'bn-IN' : 'en-IN');
        utterance.rate = 0.95;
        utterance.onstart = () => {
          if (!active()) return;
          clearTimeout(this.watchdog);
          this.started = true;
          this.starting = false;
          // Mark the personal greeting when it begins so a route change cannot
          // replay it while the remaining long guidance continues in chunks.
          if (guidance.greetingId) this.greeted.add(guidance.greetingId);
          this.notify('speaking');
        };
        utterance.onend = () => {
          if (!active()) return;
          chunkIndex += 1;
          if (chunkIndex >= chunks.length) {
            clearTimeout(this.watchdog);
            this.seen.add(guidance.key);
            if (guidance.greetingId) this.greeted.add(guidance.greetingId);
            this.utterance = null;
            this.notify('ready');
            return;
          }
          setTimeout(speakNext, 80);
        };
        utterance.onerror = (event) => {
          if (!active() || event.error === 'canceled' || event.error === 'interrupted') return;
          this.seen.delete(guidance.key);
          blocked();
        };
        window.speechSynthesis.speak(utterance);
      };
      this.starting = true;
      this.notify('starting');
      this.watchdog = setTimeout(blocked, 1800);
      window.speechSynthesis.resume();
      speakNext();
    } catch {
      blocked();
    }
  }
}
