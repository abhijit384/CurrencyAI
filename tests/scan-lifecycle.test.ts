import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScanLifecycle } from '@/scan/ScanLifecycle';
import type { RecognitionDecision } from '@/types/recognition';

const decision = (
  denomination: RecognitionDecision['finalDenomination'] = '500',
): RecognitionDecision => ({
  status: denomination ? 'SUCCESS' : 'LOW_CONFIDENCE',
  finalDenomination: denomination,
  confidenceLevel: 'HIGH',
  reasonCodes: [],
  needsRetake: false,
  predictionMode: 'on-device',
  isDemo: false,
  visualSecurity: {
    status: 'NO_OBVIOUS_ANOMALY',
    assessment: 'VISUALLY_CONSISTENT',
    message: '',
    features: [],
  },
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('production scan transaction owner', () => {
  it('resets every field and status for A500, recovered B20 and C100', async () => {
    const scans = new ScanLifecycle();
    const a = scans.beginScan();
    a.update({ imageUri: 'file:///A.jpg', diagnostics: { error: 'old error' } as never });
    await scans.runScan(a.scanId, async () => decision());
    const b = scans.beginScan();
    expect(scans.state).toMatchObject({
      decision: null,
      evidence: null,
      diagnostics: null,
      imageUri: null,
      firstSide: null,
      firstDecision: null,
      denominationStatus: 'NOT_STARTED',
      securityStatus: 'NOT_STARTED',
    });
    expect(b.signal).not.toBe(a.signal);
    expect(a.signal.aborted).toBe(true);
    await scans.runScan(b.scanId, async () => ({
      ...decision('20'),
      status: 'SUCCESS_BY_MULTI_EVIDENCE',
    }));
    expect(scans.state.decision?.finalDenomination).toBe('20');
    const c = scans.beginScan();
    await scans.runScan(c.scanId, async () => decision('100'));
    expect(scans.state.decision?.finalDenomination).toBe('100');
    expect(new Set([a.scanId, b.scanId, c.scanId]).size).toBe(3);
  });
  it('ignores A security completing five seconds after B', async () => {
    vi.useFakeTimers();
    const scans = new ScanLifecycle();
    const a = scans.beginScan();
    const old = scans.runScan(a.scanId, async (tx) =>
      tx.work(
        'security',
        () =>
          new Promise<RecognitionDecision>((resolve) =>
            setTimeout(() => resolve(decision('20')), 5000),
          ),
      ),
    );
    await vi.advanceTimersByTimeAsync(0);
    const b = scans.beginScan();
    await scans.runScan(b.scanId, async () => decision('500'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(await old).toBe(false);
    expect(scans.state.decision?.finalDenomination).toBe('500');
    expect(console.info).toHaveBeenCalledWith(
      '[CurrencyAI ScanLifecycle] stale-response-ignored',
      expect.objectContaining({
        responseScanId: a.scanId,
        currentScanId: b.scanId,
        stage: 'security',
      }),
    );
  });
  it.each(['late security error', 'late uncertain denomination'])(
    'rejects %s after B succeeds',
    async (kind) => {
      const scans = new ScanLifecycle();
      const pending = deferred<RecognitionDecision>();
      const a = scans.beginScan();
      const old = scans.runScan(a.scanId, async () => pending.promise);
      await Promise.resolve();
      const b = scans.beginScan();
      await scans.runScan(b.scanId, async () => decision('500'));
      if (kind.includes('error')) pending.reject(new Error('ANALYSIS_UNAVAILABLE'));
      else pending.resolve(decision(null));
      expect(await old).toBe(false);
      expect(scans.state.decision).toMatchObject(decision('500'));
      a.setDiagnostics({ error: 'late error' });
      a.update({ evidence: null });
      a.commit(decision(null));
      expect(scans.state.decision).toMatchObject(decision('500'));
    },
  );
  it('owns one job across effect replay/remount and finalizes only once', async () => {
    const scans = new ScanLifecycle();
    const tx = scans.beginScan();
    const pending = deferred<RecognitionDecision>();
    const runner = vi.fn(async () => pending.promise);
    const first = scans.runScan(tx.scanId, runner);
    const remount = scans.runScan(tx.scanId, runner);
    expect(first).toBe(remount);
    pending.resolve(decision());
    await remount;
    expect(runner).toHaveBeenCalledOnce();
    expect(tx.commit(decision(null))).toBe(false);
    tx.update({ securityStatus: 'FAILED', denominationStatus: 'UNRESOLVED' });
    expect(scans.state.securityStatus).toBe('COMPLETED');
    expect(scans.state.decision).toMatchObject({ ...decision(), scanId: tx.scanId });
  });
  it('retains only the explicit other side and resets it on independent scans', async () => {
    const remove = vi.fn(async () => {});
    const scans = new ScanLifecycle(remove);
    const a = scans.beginScan();
    a.own('file:///A.jpg');
    a.update({ evidence: { uri: 'file:///A.jpg' } as never });
    await scans.runScan(a.scanId, async () => decision());
    scans.beginOtherSide();
    const b = scans.beginScan(true);
    expect(scans.state.firstDecision?.finalDenomination).toBe('500');
    expect(scans.state.firstSide?.uri).toBe('file:///A.jpg');
    expect(remove).not.toHaveBeenCalled();
    b.own('file:///B.jpg');
    scans.beginScan();
    await Promise.resolve();
    expect(scans.state.firstDecision).toBeNull();
    expect(remove.mock.calls.flat()).toEqual(
      expect.arrayContaining(['file:///A.jpg', 'file:///B.jpg']),
    );
  });
  it('waits for unfinished native work before deleting only retired scan resources', async () => {
    const remove = vi.fn(async () => {});
    const scans = new ScanLifecycle(remove);
    const a = scans.beginScan();
    a.own('file:///A.jpg');
    const native = deferred<void>();
    const pending = a.work('ocrNative', () => native.promise).catch(() => {});
    const b = scans.beginScan();
    b.own('file:///B.jpg');
    a.retire(); // Old cleanup cannot abort B.
    expect(b.signal.aborted).toBe(false);
    expect(remove).not.toHaveBeenCalled();
    native.resolve();
    await pending;
    expect(remove).toHaveBeenCalledWith('file:///A.jpg');
    expect(remove).not.toHaveBeenCalledWith('file:///B.jpg');
  });
  it('completes ten consecutive independent scans without retaining decisions or errors', async () => {
    const scans = new ScanLifecycle();
    const ids = new Set<string>();
    const notes = ['20', '50', '100', '200', '500'] as const;
    for (let index = 0; index < 10; index++) {
      const tx = scans.beginScan();
      ids.add(tx.scanId);
      expect(scans.state.decision).toBeNull();
      await scans.runScan(tx.scanId, async () => decision(notes[index % notes.length]));
      expect(scans.state).toMatchObject({
        phase: 'COMPLETED',
        denominationStatus: 'RESOLVED',
        securityStatus: 'COMPLETED',
      });
      expect(scans.state.decision?.finalDenomination).toBe(notes[index % notes.length]);
    }
    expect(ids.size).toBe(10);
  });
});
