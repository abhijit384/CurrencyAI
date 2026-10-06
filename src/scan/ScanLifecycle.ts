import type { CaptureGeometry } from '@/camera/GuideGeometry';
import type { ScanDiagnostics } from '@/ml/TFLiteDiagnostics';
import type { NoteEvidence } from '@/security/SecurityTypes';
import { isSuccessfulSupportedDenomination, type RecognitionDecision } from '@/types/recognition';

export type ScanPhase =
  | 'IDLE'
  | 'CAPTURING'
  | 'PREPROCESSING'
  | 'RECOGNIZING'
  | 'DENOMINATION_RECOVERY'
  | 'DENOMINATION_RESOLVED'
  | 'SECURITY_ANALYZING'
  | 'COMPLETED'
  | 'FAILED';
export type DenominationStatus =
  'NOT_STARTED' | 'PROCESSING' | 'RESOLVED' | 'UNRESOLVED' | 'FAILED';
export type SecurityStatus = 'NOT_STARTED' | 'PROCESSING' | 'COMPLETED' | 'INCONCLUSIVE' | 'FAILED';
export interface ScanState {
  scanId: string | null;
  phase: ScanPhase;
  stage: string;
  denominationStatus: DenominationStatus;
  securityStatus: SecurityStatus;
  imageUri: string | null;
  imageBase64: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  decision: RecognitionDecision | null;
  diagnostics: ScanDiagnostics | null;
  geometry: CaptureGeometry | null;
  evidence: NoteEvidence | null;
  firstSide: NoteEvidence | null;
  firstDecision: RecognitionDecision | null;
}
export const freshScanState = (): ScanState => ({
  scanId: null,
  phase: 'IDLE',
  stage: 'Preparing image',
  denominationStatus: 'NOT_STARTED',
  securityStatus: 'NOT_STARTED',
  imageUri: null,
  imageBase64: null,
  imageWidth: null,
  imageHeight: null,
  decision: null,
  diagnostics: null,
  geometry: null,
  evidence: null,
  firstSide: null,
  firstDecision: null,
});
let sequence = 0;
const session = Math.random().toString(36).slice(2);
const uniqueId = () => `${session}-${Date.now().toString(36)}-${++sequence}`;
export class StaleScanError extends Error {
  constructor() {
    super('SCAN_CANCELLED');
    this.name = 'StaleScanError';
  }
}
export interface TimelineStage {
  stage: string;
  status: string;
  ms: number;
}

/** One owner for state, cancellation, finalization, pending work and resource lifetime. */
export class ScanTransaction {
  readonly controller = new AbortController();
  readonly timeline: TimelineStage[] = [];
  readonly resources = new Set<string>();
  job?: Promise<boolean>;
  retired = false;
  private pending = 0;
  private finalized = false;
  private cleaning = false;
  constructor(
    readonly scanId: string,
    private readonly store: ScanLifecycle,
    private readonly removeResource: (uri: string) => Promise<void>,
  ) {}
  get signal() {
    return this.controller.signal;
  }
  isCurrent(stage: string) {
    return this.store.accepts(this, stage);
  }
  check(stage: string) {
    if (!this.isCurrent(stage)) throw new StaleScanError();
  }
  update(update: Partial<Omit<ScanState, 'scanId' | 'decision'>>) {
    if (!this.finalized) this.store.update(this, update);
  }
  setDiagnostics(update: Partial<ScanDiagnostics>) {
    if (!this.isCurrent('diagnostics')) return;
    this.update({ diagnostics: { ...this.store.state.diagnostics, ...update } as ScanDiagnostics });
  }
  own(uri: string) {
    this.resources.add(uri);
  }
  async work<T>(stage: string, action: () => Promise<T>): Promise<T> {
    this.check(stage);
    this.pending++;
    const started = Date.now();
    try {
      const result = await action();
      this.check(stage);
      this.timeline.push({ stage, status: 'OK', ms: Date.now() - started });
      return result;
    } catch (error) {
      this.timeline.push({
        stage,
        status: error instanceof StaleScanError ? 'CANCELLED' : 'FAILED',
        ms: Date.now() - started,
      });
      throw error;
    } finally {
      this.pending--;
      void this.cleanup();
    }
  }
  commit(decision: RecognitionDecision) {
    if (!this.isCurrent('final-result') || this.finalized) return false;
    this.finalized = true;
    decision = { ...decision, scanId: this.scanId };
    const successful = isSuccessfulSupportedDenomination(decision);
    const technical = ['PROCESSING_ERROR', 'MODEL_UNAVAILABLE', 'ANALYSIS_UNAVAILABLE'].includes(
      decision.status,
    );
    const security = decision.visualSecurity;
    const securityStatus: SecurityStatus = !successful
      ? 'NOT_STARTED'
      : security?.assessment === 'SPECIMEN_OR_SAMPLE' ||
          security?.assessment === 'VISUALLY_CONSISTENT' ||
          security?.assessment === 'SUSPICIOUS'
        ? 'COMPLETED'
        : security?.assessment === 'UNABLE_TO_VERIFY'
          ? 'INCONCLUSIVE'
          : 'FAILED';
    // The decision, denomination and security statuses change together, exactly once.
    this.store.update(this, {
      decision,
      phase: technical ? 'FAILED' : 'COMPLETED',
      denominationStatus: successful ? 'RESOLVED' : technical ? 'FAILED' : 'UNRESOLVED',
      securityStatus,
    });
    console.info('[CurrencyAI ScanLifecycle] final-commit', {
      scanId: this.scanId,
      denomination: decision.finalDenomination,
      denominationStatus: this.store.state.denominationStatus,
      securityStatus,
    });
    this.printTimeline(decision.status, decision);
    this.store.notifyCompleted(this.scanId);
    return true;
  }
  printTimeline(finalStatus: string, decision?: RecognitionDecision) {
    const stages = ['capture', 'preprocess', 'tflite', 'ocr', 'denominationRecovery', 'security'];
    console.info('[CurrencyAI ScanTimeline]', {
      scanId: this.scanId,
      stages: stages.map((stage) => {
        const entries = this.timeline.filter((entry) => entry.stage === stage);
        const status = entries.length ? entries.at(-1)!.status : 'SKIPPED';
        return {
          stage,
          status:
            stage === 'security' && decision?.visualSecurity?.assessment === 'UNABLE_TO_VERIFY'
              ? 'UNABLE'
              : status,
          ms: entries.reduce((total, entry) => total + entry.ms, 0),
        };
      }),
      finalDenomination: decision?.finalDenomination ?? null,
      finalStatus,
      securityAssessment:
        decision?.visualSecurity?.assessment ?? decision?.visualSecurity?.status ?? 'NOT_STARTED',
    });
  }
  retire() {
    this.retired = true;
    this.controller.abort(); // This transaction's controller only.
    void this.cleanup();
  }
  async cleanup() {
    if (!this.retired || this.pending || this.cleaning) return;
    this.cleaning = true;
    for (const uri of this.resources) {
      try {
        await this.removeResource(uri);
      } catch {
        console.warn('[CurrencyAI ScanResource] cleanup-failed', { scanId: this.scanId });
      }
    }
    this.resources.clear();
    this.cleaning = false;
  }
}

/** Provider-scoped; no module-global candidate, job or decision cache. */
export class ScanLifecycle {
  state = freshScanState();
  private current: ScanTransaction | null = null;
  private previousScanId: string | null = null;
  private retained = new Set<ScanTransaction>();
  private listeners = new Set<() => void>();
  constructor(
    private readonly removeResource: (uri: string) => Promise<void> = async () => {},
    private readonly onCompleted: (scanId: string) => void | Promise<void> = () => {},
  ) {}
  notifyCompleted(scanId: string) {
    // Diagnostics must neither delay result navigation nor turn a committed result into an error.
    void Promise.resolve()
      .then(() => this.onCompleted(scanId))
      .catch(() => {
        console.warn('[CurrencyAI Gemini Usage Diagnostics] summary-unavailable', { scanId });
      });
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getSnapshot = () => this.state;
  private publish(state: ScanState) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
  accepts(transaction: ScanTransaction, stage: string) {
    const ok = this.current === transaction && !transaction.signal.aborted;
    if (!ok)
      console.info('[CurrencyAI ScanLifecycle] stale-response-ignored', {
        responseScanId: transaction.scanId,
        currentScanId: this.current?.scanId ?? null,
        stage,
      });
    return ok;
  }
  update(transaction: ScanTransaction, update: Partial<ScanState>) {
    if (this.accepts(transaction, 'state-update')) this.publish({ ...this.state, ...update });
  }
  beginScan = (preserveFirstSide = false) => {
    const previousScanId = this.current?.scanId ?? this.previousScanId;
    const firstSide = preserveFirstSide ? this.state.firstSide : null;
    const firstDecision = preserveFirstSide ? this.state.firstDecision : null;
    this.release(firstSide?.uri);
    const transaction = new ScanTransaction(uniqueId(), this, this.removeResource);
    this.current = transaction;
    this.publish({
      ...freshScanState(),
      scanId: transaction.scanId,
      phase: 'CAPTURING',
      firstSide,
      firstDecision,
    });
    console.info('[CurrencyAI ScanLifecycle] reset', {
      newScanId: transaction.scanId,
      previousScanId,
      denomination: 'NOT_STARTED',
      security: 'NOT_STARTED',
    });
    return transaction;
  };
  private release(preservedUri?: string) {
    if (this.current) {
      this.previousScanId = this.current.scanId;
      if (preservedUri && this.current.resources.has(preservedUri)) this.retained.add(this.current);
      else this.current.retire();
    }
    for (const tx of this.retained) {
      if (!preservedUri || !tx.resources.has(preservedUri)) {
        tx.retire();
        this.retained.delete(tx);
      }
    }
    this.current = null;
  }
  reset = (preserveFirstSide = false) => {
    const { firstSide, firstDecision } = this.state;
    this.release(preserveFirstSide ? firstSide?.uri : undefined);
    this.publish({
      ...freshScanState(),
      firstSide: preserveFirstSide ? firstSide : null,
      firstDecision: preserveFirstSide ? firstDecision : null,
    });
  };
  beginOtherSide = () => {
    const firstSide = this.state.firstSide ?? this.state.evidence;
    const firstDecision = this.state.firstDecision ?? this.state.decision;
    this.release(firstSide?.uri);
    this.publish({ ...freshScanState(), firstSide, firstDecision });
  };
  getTransaction = (scanId: string | null) =>
    this.current?.scanId === scanId ? this.current : null;
  runScan = (scanId: string, runner: (tx: ScanTransaction) => Promise<RecognitionDecision>) => {
    const tx = this.getTransaction(scanId);
    if (!tx) return Promise.resolve(false);
    // Microtask prevents synchronous runner callbacks from racing the assignment.
    tx.job ??= Promise.resolve()
      .then(() => tx.work('pipeline', async () => runner(tx)))
      .then((decision) => tx.commit(decision))
      .catch((error) => {
        if (error instanceof StaleScanError || !tx.isCurrent('pipeline-failure')) {
          tx.printTimeline('CANCELLED');
          return false;
        }
        throw error;
      });
    return tx.job;
  };
}
