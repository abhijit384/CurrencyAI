import { afterEach, describe, expect, it, vi } from 'vitest';
const native = vi.hoisted(() => ({ voices: vi.fn<() => Promise<unknown[]>>() }));
vi.mock('expo-speech', () => ({
  getAvailableVoicesAsync: native.voices,
  stop: vi.fn(async () => {}),
  speak: vi.fn(),
}));
import { prepareHomeVoice } from '@/accessibility/VoiceAssistantService';
afterEach(() => vi.useRealTimers());
describe('Home native speech initialization', () => {
  it('keeps the intro pending past five seconds and resolves on actual native readiness', async () => {
    vi.useFakeTimers();
    let resolve!: (voices: unknown[]) => void;
    native.voices.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const ready = vi.fn();
    const pending = prepareHomeVoice().then(ready);
    await vi.advanceTimersByTimeAsync(10000);
    expect(ready).not.toHaveBeenCalled();
    resolve([{ identifier: 'en-IN' }]);
    await pending;
    expect(ready).toHaveBeenCalledWith(true);
  });
  it('handles missing voices and native errors without submitting speech', async () => {
    native.voices.mockResolvedValueOnce([]);
    expect(await prepareHomeVoice()).toBe(false);
    native.voices.mockRejectedValueOnce(new Error('native unavailable'));
    expect(await prepareHomeVoice()).toBe(false);
    native.voices.mockImplementationOnce(() => {
      throw new Error('native unavailable');
    });
    expect(await prepareHomeVoice()).toBe(false);
  });
});
