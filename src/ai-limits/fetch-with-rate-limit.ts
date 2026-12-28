const RATE_LIMIT_STATUS = 429;
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 2_000;
const MAX_DELAY_MS = 20_000;

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function readDelayMs(response: Response, attempt: number): number {
  const seconds = Number(response.headers.get('retry-after'));
  const asked = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : BASE_DELAY_MS * 2 ** attempt;
  return Math.min(asked, MAX_DELAY_MS);
}

/**
 * Many clients at once can hit a model's per-minute limit. The refused call cost nothing, so it is repeated after a short wait
 * instead of handing the whole turn to the dearer Claude (2026-12-28). Every other answer is returned as it is.
 */
export async function fetchWithRateLimit(send: () => Promise<Response>, sleep: (ms: number) => Promise<void> = pause): Promise<Response> {
  for (let attempt = 0; ; attempt += 1) {
    const response = await send();
    if (response.status !== RATE_LIMIT_STATUS || attempt === MAX_RETRIES) return response;
    await sleep(readDelayMs(response, attempt));
  }
}
