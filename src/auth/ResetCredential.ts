/** Purpose-bound reset credential stays in memory. Never put it in a route, log or storage. */
export class ResetCredential {
  private token: string | null = null;
  private expiresAt = 0;
  constructor(private readonly now: () => number = Date.now) {}
  set(token: string, expiresSeconds: number) {
    this.token = token;
    this.expiresAt = this.now() + Math.min(300, Math.max(0, expiresSeconds)) * 1000;
  }
  valid() {
    if (!this.token || this.now() >= this.expiresAt) {
      this.clear();
      return false;
    }
    return true;
  }
  get() {
    if (!this.valid())
      throw Object.assign(new Error('Reset verification has expired.'), { code: 'RESET_EXPIRED' });
    return this.token!;
  }
  clear() {
    this.token = null;
    this.expiresAt = 0;
  }
}
