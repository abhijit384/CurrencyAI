export type VoiceCategory =
  | 'SCREEN_INTRO'
  | 'FORM_INSTRUCTION'
  | 'FORM_ERROR'
  | 'CAMERA_GUIDANCE'
  | 'PROCESSING'
  | 'DENOMINATION_RESULT'
  | 'SECURITY_RESULT'
  | 'CRITICAL_WARNING'
  | 'INFORMATION';
export type VoicePriority = 'INFORMATION' | 'STATUS' | 'GUIDANCE' | 'RESULT' | 'CRITICAL';
const ranks: Record<VoicePriority, number> = {
  INFORMATION: 1,
  STATUS: 2,
  GUIDANCE: 3,
  RESULT: 4,
  CRITICAL: 5,
};
export interface VoiceOwner {
  id: string;
  screen: string;
  route: string;
  scanId?: string;
  parentId?: string;
}
export interface VoiceMessage {
  key: string;
  text: string;
  category: VoiceCategory;
  priority?: VoicePriority;
  cooldownMs?: number;
  once?: boolean;
  explicit?: boolean;
  rate?: number;
  /** Optional focus-session acknowledgement after text is handed to the ready driver. */
  onDispatched?: () => void;
}
export interface SpeechDriver {
  ready?(): Promise<boolean>;
  stop(): Promise<void>;
  speak(
    text: string,
    options: {
      language: string;
      rate: number;
      onDone: () => void;
      onStopped: () => void;
      onError: () => void;
      useApplicationAudioSession: boolean;
    },
  ): void;
}
/** No native FIFO queue. Each delayed operation rechecks both owner and utterance generation. */
export class VoiceGuidanceManager {
  private owner: VoiceOwner | null = null;
  private generation = 0;
  private serial = 0;
  private barrier: Promise<boolean> = Promise.resolve(true);
  private active = true;
  private enabled = true;
  private language = 'en-IN';
  private rate = 0.9;
  private current: { generation: number; priority: number } | null = null;
  private last: VoiceMessage | null = null;
  private seen = new Map<string, number>();
  private recentText = new Map<string, number>();
  constructor(
    private readonly driver: SpeechDriver,
    private readonly log: (event: Record<string, unknown>) => void = () => {},
    private readonly now = Date.now,
  ) {}
  enter(screen: string, route: string, scanId?: string): VoiceOwner {
    this.leaveCurrent();
    this.owner = { id: `voice-${++this.serial}`, screen, route, scanId };
    return this.owner;
  }
  isCurrent(owner: VoiceOwner | null | undefined): boolean {
    return Boolean(owner && this.owner?.id === owner.id && this.active);
  }
  private event(action: string, owner: VoiceOwner | null, message?: VoiceMessage) {
    this.log({
      owner: owner?.id,
      screen: owner?.screen,
      scanId: owner?.scanId,
      category: message?.category,
      action,
      messageKey: message?.key,
    });
  }
  private halt(action = 'STOP') {
    this.generation++;
    this.current = null;
    this.event(action, this.owner);
    // Call stop immediately; wait for ALL preceding native stop promises before any new speak.
    let stopped: Promise<boolean>;
    try {
      stopped = this.driver.stop().then(
        () => true,
        () => {
          this.event('TTS_ERROR', this.owner);
          return false;
        },
      );
    } catch {
      this.event('TTS_ERROR', this.owner);
      stopped = Promise.resolve(false);
    }
    this.barrier = Promise.all([this.barrier, stopped]).then(([, success]) => success);
  }
  leave(owner: VoiceOwner | null | undefined) {
    if (owner && this.owner?.id === owner.id) this.leaveCurrent();
  }
  leaveCurrent() {
    this.halt();
    this.owner = null;
    this.last = null;
    this.seen.clear();
    this.recentText.clear();
  }
  routeChanged(route: string) {
    if (this.owner && this.owner.route !== route) this.leaveCurrent();
  }
  setActive(active: boolean) {
    this.active = active;
    if (!active) this.leaveCurrent();
  }
  configure(enabled: boolean, language: string, rate: number) {
    this.language = language;
    this.rate = Math.max(0.5, Math.min(1.5, rate));
    if (this.enabled && !enabled) {
      this.halt();
      this.last = null;
      this.seen.clear();
      this.recentText.clear();
    }
    this.enabled = enabled;
  }
  cancel(owner: VoiceOwner | null) {
    if (this.isCurrent(owner)) {
      this.halt();
      this.last = null;
    }
  }
  speak(owner: VoiceOwner | null, message: VoiceMessage): boolean {
    if (!this.isCurrent(owner)) {
      this.event('DISCARD_STALE', owner, message);
      return false;
    }
    if (!this.enabled && !message.explicit) return false;
    const key = `${message.category}:${message.key}:${message.text}`;
    const lastAt = this.seen.get(key);
    const textAt = this.recentText.get(message.text);
    if (
      !message.explicit &&
      lastAt !== undefined &&
      (message.once ||
        (this.last?.text === message.text && this.now() - lastAt < (message.cooldownMs ?? 3000)))
    ) {
      this.event('DEDUPED', owner, message);
      return false;
    }
    if (
      !message.explicit &&
      this.last?.text === message.text &&
      textAt !== undefined &&
      this.now() - textAt < (message.cooldownMs ?? 3000)
    ) {
      this.event('DEDUPED', owner, message);
      return false;
    }
    const priority = ranks[message.priority ?? 'INFORMATION'];
    if (this.current && priority < this.current.priority && !message.explicit) {
      this.event('DISCARD_PRIORITY', owner, message);
      return false;
    }
    this.halt(this.current ? 'INTERRUPTED' : 'STOP');
    const generation = this.generation;
    this.current = { generation, priority };
    this.last = message;
    this.seen.set(key, this.now());
    this.recentText.set(message.text, this.now());
    void this.barrier.then(async (stopped) => {
      if (
        !this.isCurrent(owner) ||
        generation !== this.generation ||
        (!this.enabled && !message.explicit)
      ) {
        this.event('DISCARD_STALE', owner, message);
        return;
      }
      if (!stopped) {
        this.current = null;
        this.event('TTS_CANCEL_FAILED', owner, message);
        return;
      }
      const done = () => {
        if (generation === this.generation) this.current = null;
      };
      try {
        // Android's pending-engine utterance list is not cleared by native stop().
        // Warm up with a non-speaking query before handing any text to that engine.
        const ready = this.driver.ready ? await this.driver.ready() : true;
        if (
          !this.isCurrent(owner) ||
          generation !== this.generation ||
          (!this.enabled && !message.explicit)
        ) {
          this.event('DISCARD_STALE', owner, message);
          return;
        }
        if (!ready) {
          done();
          this.event('TTS_ERROR', owner, message);
          return;
        }
        this.driver.speak(message.text, {
          language: this.language,
          rate: message.rate === undefined ? this.rate : Math.max(0.5, Math.min(1.5, message.rate)),
          useApplicationAudioSession: false,
          onDone: done,
          onStopped: done,
          onError: () => {
            done();
            this.event('TTS_ERROR', owner, message);
          },
        });
        this.event('SPEAK', owner, message);
        try {
          message.onDispatched?.();
        } catch {
          /* Optional lifecycle acknowledgement must not change speech. */
        }
      } catch {
        done();
        this.event('TTS_ERROR', owner, message);
      }
    });
    return true;
  }
  repeat(owner: VoiceOwner | null) {
    if (this.isCurrent(owner) && this.last) this.speak(owner, { ...this.last, explicit: true });
  }
  repeatCurrent() {
    this.repeat(this.owner);
  }
  announceCurrent(text: string, key: string, priority: VoicePriority = 'STATUS') {
    if (!this.owner) return false;
    return this.speak(this.owner, {
      key,
      text,
      category: 'INFORMATION',
      priority,
      explicit: true,
    });
  }
  remember(owner: VoiceOwner | null, message: VoiceMessage) {
    if (this.isCurrent(owner)) this.last = message;
  }
  leaveTransferred(owner: VoiceOwner) {
    if (this.owner?.parentId === owner.id) this.leaveCurrent();
  }
  attachScan(owner: VoiceOwner | null, scanId: string): VoiceOwner | null {
    if (!this.isCurrent(owner) || !owner) return null;
    const next = this.enter(owner.screen, owner.route, scanId);
    next.parentId = owner.parentId ?? owner.id;
    return next;
  }
}
