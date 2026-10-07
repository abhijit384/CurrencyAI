export type VoiceStatus = 'ready' | 'starting' | 'awaiting-interaction' | 'unavailable';
type Guidance = { text: string; key: string; route: string; manual: boolean; greetingId?: string };
export const screenGuidance: Record<string, string> = {
  '/': 'CurrencyAI. AI-powered Indian currency recognition and assistance. Select Scan a Note to begin.',
  '/scan': 'CurrencyAI scanner. Take a clear photo of one currency note or upload an image.',
  '/login': 'CurrencyAI login. Enter your email and password.',
  '/signup': 'Create your CurrencyAI account.',
  '/verify': 'Enter the six-digit verification code sent to your email.',
  '/forgot-password': 'Enter your email to reset your password.',
  '/reset-password': 'Create your new password.',
  '/dashboard': 'CurrencyAI dashboard.',
  '/history': 'Scan history.',
  '/settings': 'CurrencyAI settings.',
  '/settings/accessibility': 'CurrencyAI accessibility settings.',
  '/profile': 'CurrencyAI profile.',
  '/technology': 'CurrencyAI technology.',
  '/wearable': 'CurrencyAI Vision Clip. A planned wearable integration.',
  '/accessibility': 'CurrencyAI accessibility assistance.',
  '/privacy': 'CurrencyAI privacy information.',
  '/terms': 'CurrencyAI terms and use information.',
  '/download': 'Get CurrencyAI. Download the Android app, or add CurrencyAI Web to your iPhone Home Screen.',
  '/iphone': 'CurrencyAI for iPhone. Follow the Safari steps to add CurrencyAI to your Home Screen. Use the Hear iPhone setup instructions button for spoken steps.',
};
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
  constructor(private readonly notify: (status: VoiceStatus) => void = () => {}) {}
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
    const text = screenGuidance[route];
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
      const utterance = new window.SpeechSynthesisUtterance(guidance.text);
      this.utterance = utterance; // Retain it until playback completes.
      this.starting = true;
      const voices = window.speechSynthesis.getVoices();
      utterance.voice =
        voices.find((v) => v.lang.toLowerCase() === 'en-in') ??
        voices.find((v) => v.lang.toLowerCase() === 'en-gb') ??
        voices.find((v) => v.lang.toLowerCase() === 'en-us') ??
        voices.find((v) => /^en([-_]|$)/i.test(v.lang)) ??
        null;
      utterance.lang = utterance.voice?.lang ?? 'en-IN';
      utterance.rate = 0.95;
      utterance.onstart = () => {
        if (!active()) return;
        clearTimeout(this.watchdog);
        this.started = true;
        this.starting = false;
        this.seen.add(guidance.key);
        if (guidance.greetingId) this.greeted.add(guidance.greetingId);
        this.notify('ready');
      };
      utterance.onend = () => {
        if (active()) {
          clearTimeout(this.watchdog);
          this.utterance = null;
        }
      };
      utterance.onerror = (event) => {
        if (!active() || event.error === 'canceled' || event.error === 'interrupted') return;
        this.seen.delete(guidance.key);
        blocked();
      };
      this.notify('starting');
      this.watchdog = setTimeout(blocked, 1800);
      window.speechSynthesis.resume();
      window.speechSynthesis.speak(utterance);
    } catch {
      blocked();
    }
  }
}
