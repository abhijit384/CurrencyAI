import { randomUUID } from 'node:crypto';

/** Per-user bounded cost/concurrency protection. Leases belong to HTTP requests. */
export class SecurityRequestGate {
  private entries = new Map<string, { count: number; until: number; leases: Set<string> }>();
  // Ten recovered scans use 20 calls; a single transient retry per call uses at most 40.
  constructor(
    private readonly now: () => number = Date.now,
    private readonly budget = 40,
    private readonly concurrency = 4,
  ) {}
  acquire(user: string): { lease: string; code?: never } | { lease: null; code: string } {
    const now = this.now();
    for (const [key, entry] of this.entries)
      if (!entry.leases.size && entry.until <= now) this.entries.delete(key);
    let entry = this.entries.get(user);
    if (entry && entry.until <= now) {
      entry.count = 0;
      entry.until = now + 60000;
    }
    if (entry && entry.leases.size >= this.concurrency)
      return { lease: null, code: 'EVIDENCE_BUSY' };
    if ((entry && entry.count >= this.budget) || (!entry && this.entries.size >= 10000))
      return { lease: null, code: 'EVIDENCE_RATE_LIMITED' };
    entry ??= { count: 0, until: now + 60000, leases: new Set<string>() };
    const lease = randomUUID();
    entry.count++;
    entry.leases.add(lease);
    this.entries.set(user, entry);
    return { lease };
  }
  release(user: string, lease: string) {
    this.entries.get(user)?.leases.delete(lease);
  }
}
export const securityRequestGate = new SecurityRequestGate();
