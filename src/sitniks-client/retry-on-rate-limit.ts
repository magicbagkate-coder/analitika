const RATE_LIMIT_STATUS = 429;
const MAX_RETRIES = 4;
const BASE_DELAY_MS = 2_000;
const MAX_DELAY_MS = 15_000;
const CONNECT_RETRIES = 2;
const CONNECT_DELAYS_MS = [5_000, 15_000];

type HttpFailure = { response?: { status?: number; headers?: Record<string, unknown> }; message?: string; code?: string };
/** `onRateLimited` hears every 429 (try counted from 1), before the wait. */
type RetryOptions = { sleep?: (milliseconds: number) => Promise<void>; onRateLimited?: (attempt: number) => void };

function sleepFor(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function isRateLimited(error: unknown): boolean {
  return (error as HttpFailure | null)?.response?.status === RATE_LIMIT_STATUS;
}

/**
 * The server never reached Sitniks (Cloudflare): «connect ETIMEDOUT 104.18.x.x:443», «connect ENETUNREACH …», a DNS hiccup.
 * Nothing was sent, so even a message send is safe to repeat (2026-12-15/16: two such blips raised «Касания: ошибка»).
 */
function isConnectFailure(error: unknown): boolean {
  const failure = error as HttpFailure | null;
  if (failure?.response) return false;
  return /connect (ETIMEDOUT|ENETUNREACH|ECONNREFUSED|EHOSTUNREACH)/.test(failure?.message ?? '') || failure?.code === 'EAI_AGAIN';
}

/** Sitniks' own wait hint (seconds) when it sends one. */
function readRetryAfterMs(error: unknown): number | null {
  const seconds = Number((error as HttpFailure).response?.headers?.['retry-after']);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
}

/**
 * Sitniks answers "429 too many requests" when several callers (a report, the conflict watcher, other
 * tools on the same key) hit it at once; the rejected request was not executed, so repeating it after a
 * short wait is safe. Without this a burst skipped whole chats in the report (2026-10-15). A failed connection is
 * repeated twice more (5 s, then 15 s). Other errors are rethrown untouched, and after the last try the error itself is
 * rethrown to the caller's own handling.
 */
export async function retryOnRateLimit<Result>(request: () => Promise<Result>, options: RetryOptions = {}): Promise<Result> {
  const sleep = options.sleep ?? sleepFor;

  let connectFailures = 0;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await request();
    } catch (error) {
      if (isConnectFailure(error) && connectFailures < CONNECT_RETRIES) {
        await sleep(CONNECT_DELAYS_MS[connectFailures]);
        connectFailures += 1;
        continue;
      }
      if (!isRateLimited(error)) throw error;
      options.onRateLimited?.(attempt + 1);
      if (attempt === MAX_RETRIES) throw error;
      await sleep(Math.min(readRetryAfterMs(error) ?? BASE_DELAY_MS * 2 ** attempt, MAX_DELAY_MS));
    }
  }
}
