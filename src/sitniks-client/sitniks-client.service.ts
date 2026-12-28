import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import type { AxiosResponse } from 'axios';

import { AppConfigService } from '../config/app-config.service';
import { isProxyFailure } from './proxy-failure';
import { RateWindow } from './rate-window';
import { retryOnRateLimit } from './retry-on-rate-limit';
import { SitniksEgressService, type SitniksEgress } from './sitniks-egress.service';
import { currentSitniksLane, type SitniksLane } from './sitniks-lane';

type QueryParams = Record<string, string | number | boolean | string[] | undefined>;
/** The axios options that send one request through a proxy; empty = straight from the server. */
type Route = { httpsAgent?: SitniksEgress['agent']; proxy?: false };
type SendParams<Response> = { method: string; path: string; makeRequest: (route: Route) => Promise<AxiosResponse<Response>> };

// axios has no timeout by default (waits forever) — a single hung Sitniks request once stalled
// an entire report run with no error, no log, nothing (2026-09-14). Every request needs a bound.
const REQUEST_TIMEOUT_MS = 30_000;
const STRAIGHT: Route = {};
/** A proxy that failed is left alone this long: a dead one cost about 2 minutes on every request (2026-12-20). */
const PROXY_REST_MS = 10 * 60 * 1000;
/** All lanes whose proxy failed share the server's one address: together they stay under Sitniks' 10 per 10 s for an IP. */
const STRAIGHT_LIMIT = { limit: 7, windowMs: 10_000 };

/**
 * Low-level HTTP client for the Sitniks CRM open API: base URL and Bearer auth
 * in one place so every per-node module (chats, messages, notes, ...) stays
 * about its own endpoint, not about auth headers. Each request leaves through the proxy of the lane it runs in
 * (see runInSitniksLane), under that proxy's rate limit; a proxy that fails is replaced by a straight request.
 */
@Injectable()
export class SitniksClientService {
  private readonly logger = new Logger(SitniksClientService.name);
  private readonly proxyRestUntil = new Map<SitniksEgress['agent'], number>();
  private readonly straightWindow = new RateWindow(STRAIGHT_LIMIT);

  constructor(
    private readonly httpService: HttpService,
    private readonly appConfig: AppConfigService,
    private readonly egressService: SitniksEgressService,
  ) {}

  async get<Response>(path: string, params?: QueryParams): Promise<Response> {
    const url = this.buildUrl(path);
    return this.send({ method: 'GET', path, makeRequest: (route) => firstValueFrom(this.httpService.get<Response>(url, { headers: this.buildHeaders(), params, timeout: REQUEST_TIMEOUT_MS, ...route })) });
  }

  /** `timeoutMs` shortens the wait for one call (a video send: see SitniksChatSendService). */
  async post<Response, Body>(path: string, body: Body, options?: { timeoutMs?: number }): Promise<Response> {
    const url = this.buildUrl(path);
    return this.send({ method: 'POST', path, makeRequest: (route) => firstValueFrom(this.httpService.post<Response>(url, body, { headers: this.buildHeaders(), timeout: options?.timeoutMs ?? REQUEST_TIMEOUT_MS, ...route })) });
  }

  async put<Response, Body>(path: string, body: Body): Promise<Response> {
    const url = this.buildUrl(path);
    return this.send({ method: 'PUT', path, makeRequest: (route) => firstValueFrom(this.httpService.put<Response>(url, body, { headers: this.buildHeaders(), timeout: REQUEST_TIMEOUT_MS, ...route })) });
  }

  async patch<Response, Body>(path: string, body: Body): Promise<Response> {
    const url = this.buildUrl(path);
    return this.send({ method: 'PATCH', path, makeRequest: (route) => firstValueFrom(this.httpService.patch<Response>(url, body, { headers: this.buildHeaders(), timeout: REQUEST_TIMEOUT_MS, ...route })) });
  }

  private async send<Response>(params: SendParams<Response>): Promise<Response> {
    const lane = currentSitniksLane();
    const response = await retryOnRateLimit(() => this.attempt({ params, egress: this.pickEgress(lane) }), {
      onRateLimited: (attempt) => this.logger.warn(`Sitniks 429 for "${lane}" (${this.hasWorkingProxy(lane) ? 'proxy' : 'server'}): ${params.method} ${params.path}, try ${attempt}`),
    });
    return response.data;
  }

  /** False when the lane has no proxy, or every one of them failed lately: its requests then share the server's own address. */
  hasWorkingProxy(lane: SitniksLane): boolean {
    const egress = this.pickEgress(lane);
    return egress.agent !== null && !this.isResting(egress);
  }

  private pickEgress(lane: SitniksLane): SitniksEgress {
    return this.egressService.forLane(lane, (egress) => this.isResting(egress));
  }

  private isResting(egress: SitniksEgress): boolean {
    return (this.proxyRestUntil.get(egress.agent) ?? 0) > Date.now();
  }

  private async attempt<Response>(input: { params: SendParams<Response>; egress: SitniksEgress }): Promise<AxiosResponse<Response>> {
    const { params, egress } = input;
    if (!egress.agent) return params.makeRequest(STRAIGHT);
    if (this.isResting(egress)) return this.requestInstead(params);
    await egress.limiter?.acquire();
    try {
      return await params.makeRequest({ httpsAgent: egress.agent, proxy: false });
    } catch (error) {
      if (!isProxyFailure({ error, method: params.method })) throw error;
      this.proxyRestUntil.set(egress.agent, Date.now() + PROXY_REST_MS);
      // The code only: the error message holds the proxy's address.
      const failure = error as { code?: string; response?: { status?: number } };
      const code = failure.response?.status ?? failure.code ?? 'no answer';
      this.logger.warn(`Sitniks proxy of "${egress.lane}" failed (${code}): ${params.method} ${params.path} repeated straight, that proxy rests for 10 minutes`);
      return this.requestInstead(params);
    }
  }

  /** A straight request in place of a failed proxy, in the shared queue of all such lanes. */
  private async requestInstead<Response>(params: SendParams<Response>): Promise<AxiosResponse<Response>> {
    await this.straightWindow.acquire();
    return params.makeRequest(STRAIGHT);
  }

  private buildUrl(path: string): string {
    return `${this.appConfig.getSitniksApiUrl()}${path}`;
  }

  private buildHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${this.appConfig.getSitniksApiKey()}` };
  }
}
