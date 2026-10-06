import { useEffect, useRef, useState } from 'react';
import type { TextInput } from 'react-native';
import { authErrorMessage } from '@/accessibility/authErrorMessage';
import { haptics } from '@/accessibility/haptics';
import { useSettings } from '@/contexts/SettingsContext';
import type { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { SubmissionGate, type Field, type FieldErrors } from './validation';
export type AuthVoice = ReturnType<typeof useScreenVoice>;
export function useAuthForm(voice: AuthVoice) {
  const { settings } = useSettings();
  const fields = useRef<Partial<Record<Field, TextInput | null>>>({});
  const validationFocus = useRef<Field | null>(null);
  const focusFrame = useRef<number | null>(null);
  const gate = useRef(new SubmissionGate());
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  useEffect(
    () => () => {
      request.current?.abort();
      if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
    },
    [voice.owner],
  );
  function validate(next: FieldErrors) {
    setErrors(next);
    const first = (Object.keys(next) as Field[]).find((key) => next[key]);
    if (!first) {
      setError('');
      return true;
    }
    const message = next[first]!;
    setError(message);
    if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
    // Wait until inline error labels commit and the submit press finishes.
    focusFrame.current = requestAnimationFrame(() => {
      focusFrame.current = null;
      if (!voice.isCurrent()) return;
      if (!fields.current[first]?.isFocused()) validationFocus.current = first;
      fields.current[first]?.focus();
    });
    voice.error(message);
    void haptics.error(settings.haptics);
    return false;
  }
  async function run(operation: (signal: AbortSignal) => Promise<void>, fallback: string) {
    if (!gate.current.enter()) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    try {
      await operation(controller.signal);
    } catch (failure) {
      if (voice.isCurrent() && !controller.signal.aborted) {
        const message = authErrorMessage(failure, fallback);
        setError(message);
        voice.error(message);
        void haptics.error(settings.haptics);
      }
    } finally {
      gate.current.leave();
      setBusy(false);
      if (request.current === controller) request.current = null;
    }
  }
  const clearField = (field: Field) => {
    setErrors((current) => ({ ...current, [field]: undefined }));
    setError('');
  };
  const register = (field: Field, node: TextInput | null) => {
    fields.current[field] = node;
  };
  const focus = (field: Field) => fields.current[field]?.focus();
  const instruct = (field: Field, message: string) => {
    if (validationFocus.current === field) {
      validationFocus.current = null;
      return;
    }
    voice.field(field.toUpperCase(), message);
  };
  return { register, focus, instruct, busy, errors, error, validate, run, clearField };
}
