export interface CountdownActions {
  isCurrent(): boolean;
  onTick(seconds: number): void;
  onCapture(): void;
}
/** User-started fallback; elapsed time never implies CV readiness. */
export class HandsFreeCountdown {
  private generation = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  cancel() {
    this.generation++;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
  start(actions: CountdownActions) {
    this.cancel();
    if (!actions.isCurrent()) return;
    const generation = this.generation;
    actions.onTick(5);
    const tick = (remaining: number) => {
      this.timer = setTimeout(() => {
        this.timer = null;
        if (generation !== this.generation || !actions.isCurrent()) return;
        if (remaining === 0) {
          actions.onCapture();
          return;
        }
        actions.onTick(remaining);
        tick(remaining - 1);
      }, 1000);
    };
    tick(4);
  }
}
