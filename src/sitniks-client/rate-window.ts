type RateWindowOptions = { limit: number; windowMs: number; sleep?: (milliseconds: number) => Promise<void>; now?: () => number };

/** At most `limit` starts within any `windowMs`: a caller past it waits for the oldest start to leave the window. */
export class RateWindow {
  private readonly starts: number[] = [];
  private queue: Promise<void> = Promise.resolve();
  private readonly sleep: (milliseconds: number) => Promise<void>;
  private readonly now: () => number;

  constructor(private readonly options: RateWindowOptions) {
    this.sleep = options.sleep ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
    this.now = options.now ?? Date.now;
  }

  /** Resolves when one more request may start; callers are served in order. */
  acquire(): Promise<void> {
    const turn = this.queue.then(() => this.waitForRoom());
    this.queue = turn.catch(() => undefined);
    return turn;
  }

  private async waitForRoom(): Promise<void> {
    for (;;) {
      const now = this.now();
      while (this.starts.length > 0 && now - this.starts[0] >= this.options.windowMs) this.starts.shift();
      if (this.starts.length < this.options.limit) {
        this.starts.push(now);
        return;
      }
      await this.sleep(this.starts[0] + this.options.windowMs - now);
    }
  }
}
