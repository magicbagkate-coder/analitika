import { Body, Controller, Get, Logger, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { AppConfigService } from '../config/app-config.service';
import { clientAddress } from '../mcp/client-address';
import { AccessLimiter } from '../mcp/mcp-access';
import { passwordMatches } from '../mcp/oauth/oauth-crypto';
import { DASHBOARD_SCRIPT, dashboardPage, loginPage } from './dashboard-page';
import { DashboardDataService } from './dashboard-data.service';
import { PHOTO_HOSTS } from './pick-product-photo';
import { createSession, SESSION_DAYS, sessionSecret, sessionValid } from './dashboard-session';
import { DASHBOARD_VIEWS, parseView, type DashboardView } from './dashboard-views';

/** The page whose password was given, and that password's record. */
type Access = { stored: string; owner: DashboardView };
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': `default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data: ${PHOTO_HOSTS.join(' ')}; form-action 'self'; frame-ancestors 'none'`,
};

/**
 * The director's page (2026-12-15), behind the same password as the ChatGPT connector. HTTPS only (through the proxy), a
 * signed cookie for 30 days, and the same per-address lock-out after repeated wrong passwords as the MCP endpoint.
 */
@Controller('dashboard')
export class DashboardController {
  private readonly logger = new Logger(DashboardController.name);
  private readonly limiter = new AccessLimiter();
  private chartScript: string | null = null;

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly data: DashboardDataService,
  ) {}

  @Get()
  page(@Req() request: Request, @Res() response: Response): void {
    this.sendPage({ request, response, view: 'director' });
  }

  /** «Товар»: the four goods tables on a page of their own, with a password that opens nothing else (owner, 2026-12-23). */
  @Get('goods')
  goodsPage(@Req() request: Request, @Res() response: Response): void {
    this.sendPage({ request, response, view: 'goods' });
  }

  /** «Отдел продаж»: leads, shifts, managers, touches and returns, with its own password too (owner, 2026-12-23). */
  @Get('sales')
  salesPage(@Req() request: Request, @Res() response: Response): void {
    this.sendPage({ request, response, view: 'sales' });
  }

  /** «Маркетинг»: leads, SMM, socials, returns and goods, with its own password too (owner, 2026-12-23). */
  @Get('marketing')
  marketingPage(@Req() request: Request, @Res() response: Response): void {
    this.sendPage({ request, response, view: 'marketing' });
  }

  @Post('login')
  login(@Req() request: Request, @Res() response: Response, @Body() body: { password?: unknown; view?: unknown }): void {
    if (!this.guard(request, response)) return;
    const view = parseView(body?.view);
    const password = typeof body?.password === 'string' ? body.password : '';
    const access = this.accessFor({ password, view });
    if (!access) {
      this.limiter.recordFailure(clientAddress(request));
      this.logger.warn(`Dashboard sign-in refused from ${clientAddress(request)}`);
      return void response.status(401).set(SECURITY_HEADERS).type('html').send(loginPage(true, view));
    }
    const { cookieName, path } = DASHBOARD_VIEWS[access.owner];
    response.cookie(cookieName, createSession({ secret: sessionSecret(access.stored), now: Date.now() }), { httpOnly: true, secure: true, sameSite: 'lax', path, maxAge: SESSION_DAYS * 86_400_000 });
    response.redirect(303, DASHBOARD_VIEWS[view].path);
  }

  @Get('data')
  async dashboardData(@Req() request: Request, @Res() response: Response): Promise<void> {
    await this.sendData({ request, response, view: 'director', build: () => this.data.build() });
  }

  @Get('goods/data')
  async goodsData(@Req() request: Request, @Res() response: Response): Promise<void> {
    await this.sendData({ request, response, view: 'goods', build: () => this.data.buildGoods() });
  }

  @Get('sales/data')
  async salesData(@Req() request: Request, @Res() response: Response): Promise<void> {
    await this.sendData({ request, response, view: 'sales', build: () => this.data.buildSales() });
  }

  @Get('marketing/data')
  async marketingData(@Req() request: Request, @Res() response: Response): Promise<void> {
    await this.sendData({ request, response, view: 'marketing', build: () => this.data.buildMarketing() });
  }

  @Get('app.js')
  appScript(@Req() request: Request, @Res() response: Response): void {
    if (!this.guard(request, response)) return;
    response.set(SECURITY_HEADERS).type('application/javascript').send(DASHBOARD_SCRIPT);
  }

  @Get('chart.js')
  chartLibrary(@Req() request: Request, @Res() response: Response): void {
    if (!this.guard(request, response)) return;
    this.chartScript ??= readFileSync(join(dirname(require.resolve('chart.js')), 'chart.umd.min.js'), 'utf8');
    response.set({ ...SECURITY_HEADERS, 'Cache-Control': 'public, max-age=86400' }).type('application/javascript').send(this.chartScript);
  }

  private sendPage(params: { request: Request; response: Response; view: DashboardView }): void {
    const { request, response, view } = params;
    if (!this.guard(request, response)) return;
    response.set(SECURITY_HEADERS).type('html').send(this.signedIn({ request, view }) ? dashboardPage(view) : loginPage(false, view));
  }

  private async sendData(params: { request: Request; response: Response; view: DashboardView; build: () => Promise<object> }): Promise<void> {
    const { request, response, view, build } = params;
    if (!this.guard(request, response)) return;
    if (!this.signedIn({ request, view })) return void response.status(401).json({ error: 'sign in' });
    response.set(SECURITY_HEADERS).json(await build());
  }

  /** HTTPS and the per-address limits; false when the request was already answered. */
  private guard(request: Request, response: Response): boolean {
    const secure = request.headers['x-forwarded-proto'] === 'https' || LOOPBACK.has(request.socket.remoteAddress ?? '');
    if (!secure) return void response.status(403).send('use HTTPS'), false;
    if (!this.limiter.allow(clientAddress(request))) return void response.status(429).send('too many requests'), false;
    return true;
  }

  /** The director's password opens every page, a page's own password only that page. */
  private accessFor(params: { password: string; view: DashboardView }): Access | null {
    const owners: DashboardView[] = ['director', params.view];
    const accesses = owners.flatMap((owner): Access[] => {
      const stored = this.storedPassword(owner);
      return stored ? [{ stored, owner }] : [];
    });
    return accesses.find((access) => passwordMatches({ password: params.password, stored: access.stored })) ?? null;
  }

  private signedIn(params: { request: Request; view: DashboardView }): boolean {
    const owners: DashboardView[] = ['director', params.view];
    return owners.some((owner) => {
      const stored = this.storedPassword(owner);
      return sessionValid({ cookieHeader: params.request.headers.cookie, cookieName: DASHBOARD_VIEWS[owner].cookieName, secret: stored ? sessionSecret(stored) : null, now: Date.now() });
    });
  }

  private storedPassword(view: DashboardView): string | null {
    return view === 'director' ? this.appConfig.getMcpOAuthPasswordHash() : this.appConfig.getDashboardPasswordHash(view);
  }
}
