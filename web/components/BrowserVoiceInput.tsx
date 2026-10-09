'use client';
import { useEffect, useId, useRef, useState } from 'react';
import type { AppLanguage } from '@/lib/localization';
import { useWebVoice } from '@/components/WebVoiceGuidanceProvider';

type SpeechResult = { transcript: string };
type SpeechEvent = { resultIndex: number; results: ArrayLike<ArrayLike<SpeechResult> & { isFinal: boolean }> };
type SpeechErrorEvent = { error: string };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionConstructor = new () => Recognition;
type RecognitionWindow = Window & {
  SpeechRecognition?: RecognitionConstructor;
  webkitSpeechRecognition?: RecognitionConstructor;
};

export function BrowserVoiceInput({
  label,
  accessibilityLabel,
  compact = false,
  language = 'en',
  onTranscript,
}: {
  label: string;
  accessibilityLabel?: string;
  compact?: boolean;
  language?: AppLanguage;
  onTranscript: (transcript: string) => string | void;
}) {
  const [listening, setListening] = useState(false);
  const [status, setStatus] = useState('Voice input is ready.');
  const disclosureId = useId();
  const recognition = useRef<Recognition | null>(null);
  const finalReceived = useRef(false);
  const errorReceived = useRef(false);
  const callback = useRef(onTranscript);
  const { speak } = useWebVoice();

  useEffect(() => {
    callback.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => () => {
    recognition.current?.abort();
    window.dispatchEvent(new CustomEvent('currencyai:manual-voice', { detail: { active: false } }));
  }, []);

  function toggle() {
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    const browser = window as RecognitionWindow;
    const Constructor = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Constructor) {
      setStatus('Voice input is unavailable in this browser. You can type instead.');
      return;
    }
    try {
      const instance = new Constructor();
      recognition.current = instance;
      finalReceived.current = false;
      errorReceived.current = false;
      instance.lang = language === 'hi' ? 'hi-IN' : language === 'bn' ? 'bn-IN' : 'en-IN';
      instance.continuous = false;
      instance.interimResults = true;
      instance.maxAlternatives = 1;
      setStatus('Listening. Speak now.');
      setListening(true);
      window.dispatchEvent(new CustomEvent('currencyai:manual-voice', { detail: { active: true } }));
      instance.onresult = (event) => {
        let finalText = '';
        let interimText = '';
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          const transcript = result?.[0]?.transcript?.trim() ?? '';
          if (result?.isFinal) finalText = transcript;
          else interimText = transcript;
        }
        if (interimText) setStatus(`Hearing: ${interimText}`);
        if (finalText) {
          finalReceived.current = true;
          const response = callback.current(finalText) || 'Voice input added. Review it before continuing.';
          setStatus(response);
          window.dispatchEvent(new CustomEvent('currencyai:manual-voice', { detail: { active: false } }));
          speak(response, `manual-voice-input-${Date.now()}`);
        }
      };
      instance.onerror = (event) => {
        errorReceived.current = true;
        setListening(false);
        recognition.current = null;
        window.dispatchEvent(new CustomEvent('currencyai:manual-voice', { detail: { active: false } }));
        setStatus(event.error === 'not-allowed'
          ? 'Microphone access was not allowed. Allow it in browser settings to use voice input.'
          : 'Voice input did not finish. Tap to try again or type instead.');
      };
      instance.onend = () => {
        setListening(false);
        recognition.current = null;
        window.dispatchEvent(new CustomEvent('currencyai:manual-voice', { detail: { active: false } }));
        if (!finalReceived.current && !errorReceived.current) setStatus('No speech was detected. Tap to try again or type instead.');
      };
      instance.start();
    } catch {
      recognition.current = null;
      setListening(false);
      setStatus('Voice input could not start. Allow microphone access or type instead.');
      window.dispatchEvent(new CustomEvent('currencyai:manual-voice', { detail: { active: false } }));
    }
  }

  return (
    <div className={`browser-voice-input${compact ? ' compact' : ''}`} data-idle={status === 'Voice input is ready.'}>
      <button className="button secondary browser-voice-button" type="button" onClick={toggle} aria-label={listening ? 'Stop voice input' : accessibilityLabel ?? label} aria-describedby={disclosureId} aria-pressed={listening}>
        <span aria-hidden="true">🎙</span> {listening ? 'Stop listening' : label}
      </button>
      <span className="browser-voice-status" role="status" aria-live="polite">{status}</span>
      <span className="sr-only" id={disclosureId}>When you press this button, your browser speech service transcribes speech into text. Review the words before sending them or opening a page.</span>
    </div>
  );
}
