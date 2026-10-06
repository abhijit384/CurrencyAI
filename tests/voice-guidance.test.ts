import { describe, expect, it, vi } from 'vitest';
import {
  VoiceGuidanceManager,
  type SpeechDriver,
  type VoiceMessage,
} from '@/accessibility/VoiceGuidanceManager';

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const message = (text: string, priority: VoiceMessage['priority'] = 'GUIDANCE'): VoiceMessage => ({
  key: text,
  text,
  category: 'CAMERA_GUIDANCE',
  priority,
});
function harness() {
  const driver = { stop: vi.fn(async () => {}), speak: vi.fn<SpeechDriver['speak']>() };
  const logs: Record<string, unknown>[] = [];
  let time = 0;
  const manager = new VoiceGuidanceManager(
    driver,
    (event) => logs.push(event),
    () => time,
  );
  return {
    manager,
    driver,
    logs,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

describe('voice ownership and cancellation', () => {
  it('acknowledges an intro only after successful native dispatch', async () => {
    const { manager, driver } = harness();
    const onDispatched = vi.fn();
    const owner = manager.enter('home', '/home');
    manager.speak(owner, { ...message('Home.'), onDispatched });
    expect(onDispatched).not.toHaveBeenCalled();
    await flush();
    expect(driver.speak).toHaveBeenCalledTimes(1);
    expect(onDispatched).toHaveBeenCalledTimes(1);
    driver.speak.mock.lastCall![1].onDone();
    expect(onDispatched).toHaveBeenCalledTimes(1);
  });
  it('does not acknowledge a cancelled pending intro or a failed native dispatch', async () => {
    const { manager, driver } = harness();
    const onDispatched = vi.fn();
    const stale = manager.enter('home', '/home');
    manager.speak(stale, { ...message('Pending.'), onDispatched });
    const current = manager.enter('camera', '/camera');
    await flush();
    expect(onDispatched).not.toHaveBeenCalled();
    driver.speak.mockImplementationOnce(() => {
      throw new Error('native failure');
    });
    manager.speak(current, { ...message('Camera.'), onDispatched });
    await flush();
    expect(onDispatched).not.toHaveBeenCalled();
  });
  it('contains acknowledgement errors without changing successful speech', async () => {
    const { manager, driver, logs } = harness();
    const owner = manager.enter('home', '/home');
    manager.speak(owner, {
      ...message('Home.'),
      onDispatched: () => {
        throw new Error('callback failure');
      },
    });
    await flush();
    expect(driver.speak).toHaveBeenCalledTimes(1);
    expect(logs.some((log) => log.action === 'SPEAK')).toBe(true);
    expect(logs.some((log) => log.action === 'TTS_ERROR')).toBe(false);
  });
  it('stops signup immediately on OTP entry and rejects late signup callbacks', async () => {
    const { manager, driver } = harness();
    const signup = manager.enter('signup', '/auth/signup');
    manager.speak(signup, message('Enter your email.'));
    await flush();
    const calls = driver.stop.mock.calls.length;
    const otp = manager.enter('otp', '/auth/otp');
    expect(driver.stop.mock.calls.length).toBe(calls + 1);
    expect(manager.speak(signup, message('Enter your password.'))).toBe(false);
    manager.speak(otp, message('Enter the verification code.'));
    await flush();
    expect(driver.speak.mock.calls.map(([text]) => text)).toEqual([
      'Enter your email.',
      'Enter the verification code.',
    ]);
  });
  it('drops every obsolete pending message during rapid navigation', async () => {
    const { manager, driver } = harness();
    for (const screen of ['welcome', 'signup', 'otp', 'home', 'camera']) {
      const owner = manager.enter(screen, `/${screen}`);
      manager.speak(owner, message(screen));
    }
    await flush();
    expect(driver.speak.mock.calls.map(([text]) => text)).toEqual(['camera']);
  });
  it('waits for ALL native stops, even when they resolve out of order', async () => {
    const { manager, driver } = harness();
    const finishes: (() => void)[] = [];
    driver.stop.mockImplementation(() => new Promise<void>((resolve) => finishes.push(resolve)));
    const camera = manager.enter('camera', '/scan/camera', 'scan-a');
    manager.speak(camera, message('Move closer.'));
    const processing = manager.enter('processing', '/scan/processing', 'scan-a');
    manager.speak(processing, message('Captured. Analyzing the note.', 'STATUS'));
    for (const finish of finishes.slice(1)) finish();
    await flush();
    expect(driver.speak).not.toHaveBeenCalled();
    finishes[0]!();
    await flush();
    expect(driver.speak.mock.calls.map(([text]) => text)).toEqual([
      'Captured. Analyzing the note.',
    ]);
  });
  it('uses latest camera correction, then cancels camera speech on processing', async () => {
    const { manager, driver } = harness();
    const camera = manager.enter('camera', '/scan/camera', 'scan-a');
    manager.speak(camera, message('Move closer.'));
    await flush();
    manager.speak(camera, message('Good. Hold steady.'));
    const processing = manager.enter('processing', '/scan/processing', 'scan-a');
    manager.speak(processing, message('Captured. Analyzing the note.', 'STATUS'));
    await flush();
    expect(driver.speak.mock.calls.map(([text]) => text)).toEqual([
      'Move closer.',
      'Captured. Analyzing the note.',
    ]);
  });
  it('rejects a late processing reminder after a 500 rupee result', async () => {
    const { manager, driver } = harness();
    const processing = manager.enter('processing', '/scan/processing', 'scan-a');
    manager.speak(processing, message('Analyzing.', 'STATUS'));
    await flush();
    const result = manager.enter('result', '/scan/result', 'scan-a');
    manager.speak(result, message('500 rupees.', 'RESULT'));
    expect(manager.speak(processing, message('Analysis is still in progress.', 'STATUS'))).toBe(
      false,
    );
    await flush();
    expect(driver.speak.mock.lastCall?.[0]).toBe('500 rupees.');
  });
  it('cancels result on Scan Again and rejects repeat from that result owner', async () => {
    const { manager, driver } = harness();
    const result = manager.enter('result', '/scan/result', 'scan-a');
    manager.speak(result, message('500 rupees.', 'RESULT'));
    await flush();
    const camera = manager.enter('camera', '/scan/camera');
    manager.repeat(result);
    manager.speak(camera, message('Currency scanner ready.'));
    await flush();
    expect(driver.speak.mock.calls.map(([text]) => text)).toEqual([
      '500 rupees.',
      'Currency scanner ready.',
    ]);
  });
  it('invalidates screen ownership on Back, blur and unmount', async () => {
    const { manager, driver } = harness();
    const owner = manager.enter('settings', '/settings');
    manager.speak(owner, message('Settings.'));
    await flush();
    manager.leave(owner);
    expect(manager.isCurrent(owner)).toBe(false);
    manager.repeat(owner);
    expect(manager.speak(owner, message('Old preview.'))).toBe(false);
    await flush();
    expect(driver.speak).toHaveBeenCalledTimes(1);
  });
  it('old effect cleanup cannot stop speech owned by the destination', async () => {
    const { manager, driver } = harness();
    const old = manager.enter('home', '/home');
    const current = manager.enter('camera', '/camera');
    manager.speak(current, message('Current instruction.'));
    manager.leave(old);
    await flush();
    expect(manager.isCurrent(current)).toBe(true);
    expect(driver.speak).toHaveBeenCalledTimes(1);
  });
  it('cancels on an external route change but retains the same route', async () => {
    const { manager } = harness();
    const owner = manager.enter('home', '/home');
    manager.routeChanged('/home');
    expect(manager.isCurrent(owner)).toBe(true);
    manager.routeChanged('/settings');
    expect(manager.isCurrent(owner)).toBe(false);
  });
  it('background/lock/interruption drops pending speech and resume requires a fresh owner', async () => {
    const { manager, driver } = harness();
    const owner = manager.enter('camera', '/camera');
    manager.speak(owner, message('Move left.'));
    manager.setActive(false);
    await flush();
    expect(driver.speak).not.toHaveBeenCalled();
    manager.setActive(true);
    manager.repeat(owner);
    expect(manager.speak(owner, message('Old camera.'))).toBe(false);
    const fresh = manager.enter('result', '/result', 'scan-a');
    manager.speak(fresh, message('500 rupees.', 'RESULT'));
    await flush();
    expect(driver.speak.mock.calls.map(([text]) => text)).toEqual(['500 rupees.']);
  });
  it('does not allow voice for any of ten scans to leak into its successor', async () => {
    const { manager, driver, logs } = harness();
    for (let i = 1; i <= 10; i++) {
      const camera = manager.enter('camera', '/camera', `scan-${i}`);
      manager.speak(camera, message(`Camera ${i}`));
      const processing = manager.enter('processing', '/processing', `scan-${i}`);
      manager.speak(processing, message(`Analyzing ${i}`, 'STATUS'));
      const result = manager.enter('result', '/result', `scan-${i}`);
      manager.speak(result, message(`Result ${i}`, 'RESULT'));
      await flush();
      expect(manager.speak(camera, message(`Late camera ${i}`))).toBe(false);
    }
    expect(driver.speak.mock.calls.map(([text]) => text)).toEqual(
      Array.from({ length: 10 }, (_, i) => `Result ${i + 1}`),
    );
    expect(logs.filter((log) => log.action === 'SPEAK').map((log) => log.scanId)).toEqual(
      Array.from({ length: 10 }, (_, i) => `scan-${i + 1}`),
    );
  });
  it('attaching a scan invalidates pre-capture callbacks and cleanup retires the transferred owner', async () => {
    const { manager, driver } = harness();
    const initial = manager.enter('camera', '/camera');
    manager.speak(initial, message('Move left.'));
    const scan = manager.attachScan(initial, 'scan-a')!;
    expect(manager.speak(initial, message('Old position.'))).toBe(false);
    manager.speak(scan, message('Capturing.'));
    await flush();
    expect(driver.speak.mock.calls.map(([text]) => text)).toEqual(['Capturing.']);
    manager.leaveTransferred(initial);
    expect(manager.isCurrent(scan)).toBe(false);
  });
});

describe('priority, replay, settings and TTS failures', () => {
  it('never submits text to a pending native engine, and rechecks ownership after initialization', async () => {
    const { driver, logs } = harness();
    let finish!: (ready: boolean) => void;
    const ready = new Promise<boolean>((resolve) => {
      finish = resolve;
    });
    const manager = new VoiceGuidanceManager({ ...driver, ready: () => ready }, (event) =>
      logs.push(event),
    );
    const signup = manager.enter('signup', '/signup');
    manager.speak(signup, message('Signup.'));
    await flush();
    expect(driver.speak).not.toHaveBeenCalled();
    const otp = manager.enter('otp', '/otp');
    manager.speak(otp, message('Verification code.'));
    await flush();
    finish(true);
    await flush();
    expect(driver.speak.mock.calls.map(([text]) => text)).toEqual(['Verification code.']);
    expect(logs.some((log) => log.action === 'DISCARD_STALE')).toBe(true);
  });
  it.each(['unavailable', 'throws'])('contains engine readiness failure: %s', async (mode) => {
    const { driver, logs } = harness();
    const manager = new VoiceGuidanceManager(
      {
        ...driver,
        ready: async () => {
          if (mode === 'throws') throw new Error('native detail');
          return false;
        },
      },
      (event) => logs.push(event),
    );
    const owner = manager.enter('welcome', '/welcome');
    manager.speak(owner, message('Welcome.'));
    await flush();
    expect(driver.speak).not.toHaveBeenCalled();
    expect(logs.some((log) => log.action === 'TTS_ERROR')).toBe(true);
  });
  it('critical/result speech interrupts guidance; lower priority cannot interrupt it', async () => {
    const { manager, driver } = harness();
    const owner = manager.enter('result', '/result', 'scan-a');
    manager.speak(owner, message('Move closer.'));
    await flush();
    manager.speak(owner, message('Warning. 500 rupees. Visual assessment: fake.', 'CRITICAL'));
    expect(manager.speak(owner, message('Information.', 'INFORMATION'))).toBe(false);
    await flush();
    expect(driver.speak.mock.lastCall?.[0]).toContain('Warning.');
  });
  it('native callbacks for an old utterance cannot clear the current priority', async () => {
    const { manager, driver } = harness();
    const owner = manager.enter('result', '/result');
    manager.speak(owner, message('First.'));
    await flush();
    const oldOptions = driver.speak.mock.lastCall![1];
    manager.speak(owner, message('Warning.', 'CRITICAL'));
    await flush();
    oldOptions.onDone();
    oldOptions.onStopped();
    oldOptions.onError();
    expect(manager.speak(owner, message('Old information.', 'INFORMATION'))).toBe(false);
  });
  it('releases priority on completion of the current utterance', async () => {
    const { manager, driver } = harness();
    const owner = manager.enter('result', '/result');
    manager.speak(owner, message('Result.', 'RESULT'));
    await flush();
    driver.speak.mock.lastCall![1].onDone();
    expect(manager.speak(owner, message('Saved.', 'STATUS'))).toBe(true);
  });
  it('deduplicates repeated correction and identical focus/phase text for three seconds', async () => {
    const { manager, advance } = harness();
    const owner = manager.enter('camera', '/camera');
    manager.speak(owner, message('Move closer.'));
    await flush();
    expect(manager.speak(owner, message('Move closer.'))).toBe(false);
    expect(
      manager.speak(owner, { ...message('Move closer.'), key: 'INTRO', category: 'SCREEN_INTRO' }),
    ).toBe(false);
    advance(3001);
    expect(manager.speak(owner, message('Move closer.'))).toBe(true);
  });
  it('once messages stay deduplicated for one screen entry', async () => {
    const { manager, advance } = harness();
    const owner = manager.enter('home', '/home');
    const intro = { ...message('Home.'), once: true };
    manager.speak(owner, intro);
    await flush();
    advance(10000);
    expect(manager.speak(owner, intro)).toBe(false);
    const next = manager.enter('home', '/home');
    expect(manager.speak(next, intro)).toBe(true);
  });
  it('a meaningfully changed correction can return without being silenced by cooldown', async () => {
    const { manager, driver } = harness();
    const owner = manager.enter('camera', '/camera');
    manager.speak(owner, message('Move closer.'));
    await flush();
    manager.speak(owner, message('Hold steady.'));
    await flush();
    expect(manager.speak(owner, message('Move closer.'))).toBe(true);
    await flush();
    expect(driver.speak.mock.calls.map(([text]) => text)).toEqual([
      'Move closer.',
      'Hold steady.',
      'Move closer.',
    ]);
  });
  it('replay is explicit and always belongs to the latest current-screen message', async () => {
    const { manager, driver } = harness();
    const owner = manager.enter('camera', '/camera');
    manager.speak(owner, message('Move left.'));
    await flush();
    manager.speak(owner, message('Hold steady.'));
    await flush();
    manager.repeat(owner);
    await flush();
    expect(driver.speak.mock.calls.map(([text]) => text)).toEqual([
      'Move left.',
      'Hold steady.',
      'Hold steady.',
    ]);
  });
  it('disabling voice cancels speech; reenabling cannot replay an old message', async () => {
    const { manager, driver } = harness();
    const owner = manager.enter('home', '/home');
    manager.speak(owner, message('Old introduction.'));
    manager.configure(false, 'en-IN', 0.9);
    await flush();
    expect(driver.speak).not.toHaveBeenCalled();
    expect(manager.speak(owner, message('Automatic.'))).toBe(false);
    manager.configure(true, 'en-IN', 0.9);
    manager.repeat(owner);
    await flush();
    expect(driver.speak).not.toHaveBeenCalled();
  });
  it('explicit Repeat instruction is available with automatic voice off', async () => {
    const { manager, driver } = harness();
    const owner = manager.enter('signup', '/signup');
    manager.configure(false, 'en-IN', 0.9);
    manager.remember(owner, message('Enter your name.'));
    manager.repeat(owner);
    await flush();
    expect(driver.speak.mock.lastCall?.[0]).toBe('Enter your name.');
  });
  it('applies language, bounded rate, separate iOS session, and selected preview speed', async () => {
    const { manager, driver } = harness();
    const owner = manager.enter('settings', '/settings');
    manager.configure(true, 'hi-IN', 9);
    manager.speak(owner, message('Settings.'));
    await flush();
    expect(driver.speak.mock.lastCall?.[1]).toMatchObject({
      language: 'hi-IN',
      rate: 1.5,
      useApplicationAudioSession: false,
    });
    manager.speak(owner, { ...message('Preview.'), explicit: true, rate: 0.7 });
    await flush();
    expect(driver.speak.mock.lastCall?.[1].rate).toBe(0.7);
  });
  it('survives a speak exception without crashing and logs no message text', async () => {
    const { manager, driver, logs } = harness();
    const owner = manager.enter('signup', '/signup');
    driver.speak.mockImplementationOnce(() => {
      throw new Error('private native detail');
    });
    manager.speak(owner, {
      key: 'EMAIL',
      text: 'private@example.com',
      category: 'FORM_INSTRUCTION',
    });
    await flush();
    expect(logs.some((log) => log.action === 'TTS_ERROR')).toBe(true);
    expect(JSON.stringify(logs)).not.toMatch(/private@example|private native/);
    manager.speak(owner, message('Try again.'));
    await flush();
    expect(driver.speak).toHaveBeenCalledTimes(2);
  });
  it('does not start another utterance after stop rejects, and can recover on the next successful stop', async () => {
    const { manager, driver } = harness();
    const owner = manager.enter('camera', '/camera');
    await flush();
    driver.stop.mockRejectedValueOnce(new Error('native unavailable'));
    manager.speak(owner, message('First.'));
    await flush();
    expect(driver.speak).not.toHaveBeenCalled();
    manager.speak(owner, message('Recovered.'));
    await flush();
    expect(driver.speak.mock.lastCall?.[0]).toBe('Recovered.');
  });
  it('also contains synchronous stop exceptions', async () => {
    const { manager, driver } = harness();
    const owner = manager.enter('camera', '/camera');
    await flush();
    driver.stop.mockImplementationOnce(() => {
      throw new Error('stop unavailable');
    });
    expect(() => manager.speak(owner, message('First.'))).not.toThrow();
    await flush();
    expect(driver.speak).not.toHaveBeenCalled();
  });
});
