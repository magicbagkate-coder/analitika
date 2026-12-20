import { DELAY_BETWEEN_REQUESTS_MS } from './touch.constants';

/** How many «Вибір товару» chats are looked at (and touched) at once when the lane has its own proxy limit. */
export const PARALLEL_TOUCH_CHATS = 3;

export type TouchPacing = { workers: number; pauseMs: number };

/**
 * Behind a proxy the lane's own limit (5 requests per 10 s) keeps Sitniks safe, so three chats go at once with no
 * pause of their own; straight from the server it stays one by one with the old pause (owner, 2026-12-20).
 */
export function pickTouchPacing(hasOwnLimit: boolean): TouchPacing {
  if (!hasOwnLimit) return { workers: 1, pauseMs: DELAY_BETWEEN_REQUESTS_MS };
  return { workers: PARALLEL_TOUCH_CHATS, pauseMs: 0 };
}
