import { AsyncLocalStorage } from 'node:async_hooks';

/** A group of Sitniks requests that may leave through its own proxy, so the groups never share one IP's rate limit (2026-12-19). */
export type SitniksLane = 'touch-new-bot' | 'touch-vybir' | 'junior' | 'reports' | 'default';

/** The .env variable holding each lane's proxy, «http://user:password@host:port» (several, separated by commas, are used in turn); empty = straight from the server. */
export const LANE_PROXY_ENV = new Map<SitniksLane, string>([
  ['touch-new-bot', 'SITNIKS_PROXY_TOUCH_NEW_BOT'],
  ['touch-vybir', 'SITNIKS_PROXY_TOUCH_VYBIR'],
  ['junior', 'SITNIKS_PROXY_JUNIOR'],
  ['reports', 'SITNIKS_PROXY_REPORTS'],
  ['default', 'SITNIKS_PROXY_DEFAULT'],
]);

const laneStore = new AsyncLocalStorage<SitniksLane>();

/** Runs a job so that every Sitniks request it makes, however deep, goes out through the lane's proxy. */
export function runInSitniksLane<Result>(lane: SitniksLane, job: () => Promise<Result>): Promise<Result> {
  return laneStore.run(lane, job);
}

export function currentSitniksLane(): SitniksLane {
  return laneStore.getStore() ?? 'default';
}
