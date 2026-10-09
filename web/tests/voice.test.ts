import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screenGuidance, WebVoiceManager } from '../lib/speech';
import { parsePreferences } from '../hooks/usePreferences';
import { resultSpeech, type ScanResult } from '../lib/contracts';
class Utterance {
  lang = '';
  rate = 1;
  voice: SpeechSynthesisVoice | null = null;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  constructor(public text: string) {}
}
const played: Utterance[] = [];
const synth = {
  cancel: vi.fn(),
  resume: vi.fn(),
  getVoices: vi.fn(() => [] as SpeechSynthesisVoice[]),
  speak: vi.fn((utterance: Utterance) => {
    played.push(utterance);
    utterance.onstart?.();
  }),
};
beforeEach(() => {
  vi.useFakeTimers();
  played.length = 0;
  vi.clearAllMocks();
  synth.speak.mockImplementation((utterance) => {
    played.push(utterance);
    utterance.onstart?.();
  });
  vi.stubGlobal('window', { speechSynthesis: synth, SpeechSynthesisUtterance: Utterance });
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const texts = () => played.map((value) => value.text);
function manager() {
  const voice = new WebVoiceManager();
  voice.setEnabled(true);
  return voice;
}
describe('persisted voice preferences', () => {
  it.each(['{}', 'null', 'invalid json', '{"contrast":true}', '{"voice":true}'])(
    'asks before enabling legacy or missing voice choice in %s',
    (raw) => expect(parsePreferences(raw)).toMatchObject({ voice: false, voiceConsent: 'pending' }),
  );
  it('retains the explicit spoken-guidance choice', () => {
    expect(parsePreferences('{"voice":false,"voiceConsent":"disabled"}')).toMatchObject({ voice: false, voiceConsent: 'disabled' });
    expect(parsePreferences('{"voice":true,"voiceConsent":"enabled"}')).toMatchObject({ voice: true, voiceConsent: 'enabled' });
  });
});
describe('web voice ownership and engine recovery', () => {
  it('speaks the account first-name greeting once across Home and Dashboard',()=>{
    const voice=manager();voice.setGreeting({id:'one',text:'Good morning, Abhijit'});voice.announceScreen('/');vi.advanceTimersByTime(100);voice.announceScreen('/history');vi.advanceTimersByTime(100);voice.announceScreen('/dashboard');vi.advanceTimersByTime(100);expect(texts().filter(text=>text.includes('Good morning, Abhijit'))).toHaveLength(1);
  });
  it('announces a screen once across unrelated renders', () => {
    const voice = manager();
    voice.announceScreen('/');
    vi.advanceTimersByTime(100);
    voice.announceScreen('/');
    voice.announceScreen('/');
    vi.advanceTimersByTime(500);
    expect(played).toHaveLength(1);
  });
  it('only the destination speaks during rapid navigation', () => {
    const voice = manager();
    voice.announceScreen('/');
    voice.announceScreen('/scan');
    voice.announceScreen('/history');
    vi.advanceTimersByTime(100);
    expect(texts()).toHaveLength(1);
    expect(texts()[0]).toContain('Scan history.');
  });
  it('ignores stale component callbacks and stale cancellations', () => {
    const voice = manager();
    voice.announceScreen('/scan');
    voice.announceScreen('/history');
    voice.announceStep('Old scan result.', 'old-result', '/scan');
    voice.cancel('/scan');
    vi.advanceTimersByTime(100);
    expect(texts()).toHaveLength(1);
    expect(texts()[0]).toContain('Scan history.');
  });
  it('delivers complete route guidance as sequential speech chunks', () => {
    const voice = manager();
    voice.announceScreen('/signup');
    vi.advanceTimersByTime(100);
    for (let index = 0; index < 8; index += 1) {
      played.at(-1)?.onend?.();
      vi.advanceTimersByTime(80);
    }
    expect(texts().join(' ')).toContain('Create your CurrencyAI account.');
    expect(texts().join(' ')).toContain('No phone verification code is sent.');
    expect(texts().length).toBeGreaterThan(1);
    expect(screenGuidance['/signup']).toContain(texts()[0]);
  });
  it('analyzing is once and result replaces processing', () => {
    const voice = manager();
    voice.announceScreen('/scan');
    voice.announceStep('Analyzing the note.', 'scan:processing');
    vi.advanceTimersByTime(100);
    voice.announceStep('Analyzing the note.', 'scan:processing');
    voice.announceStep('500 rupees. Real.', 'scan:result');
    vi.advanceTimersByTime(100);
    expect(texts()).toEqual(['Analyzing the note.', '500 rupees. Real.']);
    expect(synth.cancel).toHaveBeenCalled();
  });
  it('OFF suppresses automatic speech but a manual result remains available', () => {
    const voice = new WebVoiceManager();
    voice.announceScreen('/scan');
    vi.advanceTimersByTime(500);
    expect(played).toHaveLength(0);
    voice.speak('500 rupees. Real.', 'manual', true);
    expect(played).toHaveLength(1);
  });
  it('OFF cancels queued output and ON resumes the current step', () => {
    const voice = manager();
    voice.announceScreen('/scan');
    voice.announceStep('Image selected.', 'image');
    voice.setEnabled(false);
    vi.advanceTimersByTime(500);
    expect(played).toHaveLength(0);
    voice.setEnabled(true);
    voice.announceScreen('/scan');
    voice.unlockVoice();
    expect(texts()).toEqual(['Image selected.']);
  });
  it('blocked automatic speech recovers to current route on first interaction', () => {
    const notify = vi.fn();
    const voice = new WebVoiceManager(notify);
    voice.setEnabled(true);
    synth.speak.mockImplementation((utterance) => {
      played.push(utterance);
      utterance.onerror?.({ error: 'not-allowed' });
    });
    voice.announceScreen('/');
    vi.advanceTimersByTime(100);
    expect(notify).toHaveBeenLastCalledWith('awaiting-interaction');
    synth.speak.mockImplementation((utterance) => {
      played.push(utterance);
      utterance.onstart?.();
    });
    voice.announceScreen('/scan');
    voice.unlockVoice();
    expect(played.at(-1)?.text).toContain('CurrencyAI scanner.');
    expect(notify).toHaveBeenLastCalledWith('speaking');
    voice.announceScreen('/scan');
    voice.unlockVoice();
    vi.advanceTimersByTime(300);
    expect(played).toHaveLength(2);
  });
  it('first gesture and its generated click do not duplicate an utterance still starting', () => {
    synth.speak.mockImplementation((utterance) => {
      played.push(utterance);
    });
    const voice = manager();
    voice.announceScreen('/scan');
    vi.advanceTimersByTime(100);
    voice.unlockVoice();
    voice.unlockVoice();
    expect(played).toHaveLength(1);
    played[0]?.onstart?.();
    voice.unlockVoice();
    expect(played).toHaveLength(1);
  });
  it('detects silently blocked speech and rejects its late callback', () => {
    const notify = vi.fn();
    const voice = new WebVoiceManager(notify);
    voice.setEnabled(true);
    synth.speak.mockImplementation((utterance) => {
      played.push(utterance);
    });
    voice.announceScreen('/');
    vi.advanceTimersByTime(1900);
    expect(notify).toHaveBeenLastCalledWith('awaiting-interaction');
    played[0]?.onstart?.();
    expect(notify).toHaveBeenLastCalledWith('awaiting-interaction');
  });
  it('is SSR-safe and tolerates unavailable synthesis', () => {
    vi.unstubAllGlobals();
    const voice = manager();
    expect(() => voice.announceScreen('/')).not.toThrow();
    vi.stubGlobal('window', {});
    expect(() => voice.unlockVoice()).not.toThrow();
  });
  it('prefers English Indian voice without relying on a device voice name', () => {
    synth.getVoices.mockReturnValue([
      { lang: 'en-US' },
      { lang: 'en-IN' },
    ] as SpeechSynthesisVoice[]);
    const voice = manager();
    voice.announceScreen('/');
    vi.advanceTimersByTime(100);
    expect(played[0]?.voice?.lang).toBe('en-IN');
    expect(played[0]?.rate).toBe(0.95);
    synth.getVoices.mockReturnValue([]);
  });
  it.each([
    ['hi' as const, 'hi-IN', 'सुलभ'],
    ['bn' as const, 'bn-IN', 'সহজলভ্য'],
  ])('selects %s speech and localized route guidance', (language, locale, text) => {
    const notify = vi.fn();
    synth.getVoices.mockReturnValue([{ lang: locale }] as SpeechSynthesisVoice[]);
    const voice = new WebVoiceManager(notify);
    voice.setLanguage(language);
    voice.setEnabled(true);
    voice.announceScreen('/');
    vi.advanceTimersByTime(100);
    expect(played[0]?.lang).toBe(locale);
    expect(played[0]?.text).toContain(text);
    expect(notify).toHaveBeenLastCalledWith('speaking');
    synth.getVoices.mockReturnValue([]);
  });
  it('scan again cancels old result and speaks readiness', () => {
    const voice = manager();
    voice.announceScreen('/scan');
    voice.announceStep('500 rupees. Real.', 'result');
    vi.advanceTimersByTime(100);
    voice.cancel();
    voice.announceStep('Ready for another note.', 'again');
    vi.advanceTimersByTime(100);
    expect(texts().at(-1)).toBe('Ready for another note.');
  });
});
describe('concise result narration preserves status meanings', () => {
  const result: ScanResult = {
    scanId: 'test',
    denomination: 500,
    status: 'REAL',
    reasons: [],
    limitations: [],
    message: '',
  };
  it.each([
    ['REAL', '500 rupees. Real. Why Real. Visual assessment.'],
    ['FAKE', '500 rupees. Warning. Fake. Why Fake. Visual assessment.'],
    ['SPECIMEN', '500 rupees. Specimen note. This is not valid circulating currency. Why. Visual assessment.'],
    ['UNABLE_TO_VERIFY', '500 rupees. Unable to verify the visible security features. Why. Visual assessment.'],
    ['INVALID', 'This is not a supported valid currency note. Why. Visual assessment.'],
  ] as const)('%s speaks the full visible explanation', (status, text) =>
    expect(resultSpeech({ ...result, status })).toBe(text),
  );
});
