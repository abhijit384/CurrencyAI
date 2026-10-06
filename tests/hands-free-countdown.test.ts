import { afterEach, describe, expect, it, vi } from 'vitest';
import { HandsFreeCountdown } from '@/accessibility/HandsFreeCountdown';
afterEach(() => vi.useRealTimers());
describe('user-started hands-free capture', () => {
  it('captures once after five seconds, with four interim ticks', () => {
    vi.useFakeTimers();
    const countdown = new HandsFreeCountdown();
    const actions = { isCurrent: () => true, onTick: vi.fn(), onCapture: vi.fn() };
    countdown.start(actions);
    vi.advanceTimersByTime(4999);
    expect(actions.onCapture).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(actions.onCapture).toHaveBeenCalledTimes(1);
    expect(actions.onTick.mock.calls.flat()).toEqual([5, 4, 3, 2, 1]);
    vi.advanceTimersByTime(10000);
    expect(actions.onCapture).toHaveBeenCalledTimes(1);
  });
  it('cancel prevents every remaining tick and capture', () => {
    vi.useFakeTimers();
    const countdown = new HandsFreeCountdown();
    const onCapture = vi.fn();
    countdown.start({ isCurrent: () => true, onTick: vi.fn(), onCapture });
    vi.advanceTimersByTime(2000);
    countdown.cancel();
    vi.runAllTimers();
    expect(onCapture).not.toHaveBeenCalled();
  });
  it('rapid repeated activation replaces the previous countdown', () => {
    vi.useFakeTimers();
    const countdown = new HandsFreeCountdown();
    const first = vi.fn();
    const second = vi.fn();
    countdown.start({ isCurrent: () => true, onTick: vi.fn(), onCapture: first });
    vi.advanceTimersByTime(2000);
    countdown.start({ isCurrent: () => true, onTick: vi.fn(), onCapture: second });
    vi.advanceTimersByTime(3000);
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(second).toHaveBeenCalledTimes(1);
  });
  it.each(['background', 'Back', 'new scan', 'phone interruption'])(
    '%s invalidates its captured owner before timers continue',
    () => {
      vi.useFakeTimers();
      const countdown = new HandsFreeCountdown();
      let current = true;
      const onCapture = vi.fn();
      const onTick = vi.fn();
      countdown.start({ isCurrent: () => current, onTick, onCapture });
      current = false;
      vi.runAllTimers();
      expect(onCapture).not.toHaveBeenCalled();
      expect(onTick).toHaveBeenCalledTimes(1);
    },
  );
  it('manual capture cancels countdown so it cannot capture again', () => {
    vi.useFakeTimers();
    const countdown = new HandsFreeCountdown();
    const capture = vi.fn();
    countdown.start({ isCurrent: () => true, onTick: vi.fn(), onCapture: capture });
    countdown.cancel();
    capture();
    vi.runAllTimers();
    expect(capture).toHaveBeenCalledTimes(1);
  });
});
