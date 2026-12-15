import { createHash, timingSafeEqual } from 'node:crypto';

import { FAILED_AUTH_WINDOW_MS, MAX_FAILED_AUTH, RATE_LIMIT_PER_MINUTE } from './mcp.constants';

/** Above this many remembered addresses the stale ones are dropped, so a scan of many addresses cannot fill the memory. */
const MAX_TRACKED_ADDRESSES = 5000;

/** Whether a bearer token matches the stored SHA-256 (hex); compared in constant time. */
export function tokenMatches(params: { header: string | undefined; storedSha256: string | null }): boolean {
  const { header, storedSha256 } = params;
  if (!storedSha256 || !header?.startsWith('Bearer ')) return false;
  const given = createHash('sha256').update(header.slice('Bearer '.length).trim()).digest();
  const stored = Buffer.from(storedSha256, 'hex');
  return stored.length === given.length && timingSafeEqual(given, stored);
}

/** Per-address counters in memory: requests in the last minute and failed sign-ins in the last ten minutes. */
export class AccessLimiter {
  private readonly requests = new Map<string, number[]>();
  private readonly failures = new Map<string, number[]>();

  constructor(private readonly now: () => number = Date.now) {}

  /** True when this address may go on: it is neither locked out for failed sign-ins nor over the per-minute limit. */
  allow(address: string): boolean {
    if (this.recent(this.failures, address, FAILED_AUTH_WINDOW_MS).length >= MAX_FAILED_AUTH) return false;
    const recent = this.recent(this.requests, address, 60_000);
    if (recent.length >= RATE_LIMIT_PER_MINUTE) return false;
    this.requests.set(address, [...recent, this.now()]);
    this.prune();
    return true;
  }

  recordFailure(address: string): void {
    this.failures.set(address, [...this.recent(this.failures, address, FAILED_AUTH_WINDOW_MS), this.now()]);
  }

  private prune(): void {
    if (this.requests.size + this.failures.size <= MAX_TRACKED_ADDRESSES) return;
    [...this.requests.keys()].forEach((key) => { if (this.recent(this.requests, key, 60_000).length === 0) this.requests.delete(key); });
    [...this.failures.keys()].forEach((key) => { if (this.recent(this.failures, key, FAILED_AUTH_WINDOW_MS).length === 0) this.failures.delete(key); });
  }

  private recent(store: Map<string, number[]>, address: string, windowMs: number): number[] {
    return (store.get(address) ?? []).filter((time) => this.now() - time < windowMs);
  }
}
