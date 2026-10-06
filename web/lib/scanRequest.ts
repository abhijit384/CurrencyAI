export class ScanRequestOwner {
  private controller: AbortController | null = null;
  private current: string | null = null;
  begin(id: string) {
    this.cancel();
    this.current = id;
    this.controller = new AbortController();
    return this.controller.signal;
  }
  owns(id: string) {
    return this.current === id && !this.controller?.signal.aborted;
  }
  cancel() {
    this.controller?.abort();
    this.controller = null;
    this.current = null;
  }
}
