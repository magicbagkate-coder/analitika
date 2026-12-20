import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpsProxyAgent } from 'https-proxy-agent';

import { RateWindow } from './rate-window';
import { LANE_PROXY_ENV, type SitniksLane } from './sitniks-lane';

/** One proxy's share of Sitniks' per-IP limit (10 per 10 s on /chats/*): half of it, so a burst never reaches the block. */
const PROXY_LIMIT = 5;
const PROXY_WINDOW_MS = 10_000;

/** How a lane's requests leave the server: through its proxy with its own rate limit, or straight (as before) with none. */
export type SitniksEgress = { lane: SitniksLane; agent: HttpsProxyAgent<string> | null; limiter: RateWindow | null };

/**
 * Picks each lane's proxy from .env once (2026-12-19): the lanes that share a proxy address share its agent and its
 * limiter, because the limit is Sitniks' per IP. The address itself is never logged — it holds the password.
 */
@Injectable()
export class SitniksEgressService {
  private readonly logger = new Logger(SitniksEgressService.name);
  private readonly egressByLane = new Map<SitniksLane, SitniksEgress>();

  constructor(configService: ConfigService) {
    const byProxy = new Map<string, Omit<SitniksEgress, 'lane'>>();
    for (const [lane, envName] of LANE_PROXY_ENV) {
      const proxyUrl = (configService.get<string>(envName) ?? '').trim();
      if (!proxyUrl) {
        this.egressByLane.set(lane, { lane, agent: null, limiter: null });
        continue;
      }
      const shared = byProxy.get(proxyUrl) ?? { agent: new HttpsProxyAgent(proxyUrl), limiter: new RateWindow({ limit: PROXY_LIMIT, windowMs: PROXY_WINDOW_MS }) };
      byProxy.set(proxyUrl, shared);
      this.egressByLane.set(lane, { lane, ...shared });
    }
    const proxied = [...this.egressByLane.values()].filter((egress) => egress.agent).map((egress) => egress.lane);
    this.logger.log(proxied.length ? `Sitniks through proxies for: ${proxied.join(', ')}` : 'Sitniks: no proxies set, every request goes straight from the server');
  }

  forLane(lane: SitniksLane): SitniksEgress {
    return this.egressByLane.get(lane) ?? { lane, agent: null, limiter: null };
  }

  /** True when the lane leaves through a proxy with its own rate limit, so callers need no pause of their own. */
  hasOwnLimit(lane: SitniksLane): boolean {
    return this.forLane(lane).limiter !== null;
  }
}
