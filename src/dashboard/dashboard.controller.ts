import { Body, Controller, Get, Logger, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { AppConfigService } from '../config/app-config.service';
import { clientAddress } from '../mcp/client-address';
import { AccessLimiter } from '../mcp/mcp-access';
import { passwordMatches } from '../mcp/oauth/oauth-crypto';
import { DASHBOARD_SCRIPT, dashboardPage, loginPage, type DashboardView } from './dashboard-page';
import { DashboardDataService } from './dashboard-data.service';
import { PHOTO_HOSTS } from './pick-product-photo';
import { createSession, GOODS_COOKIE, SESSION_COOKIE, SESSION_DAYS, sessionSecret, sessionValid } from './dashboard-session';

const VIEW_PATHS = { director: '/dashboard', goods: '/dashboard/goods' };
type Access = { stored: string; cookieName: string; path: string };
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

  @Post('login')
  login(@Req() request: Request, @Res() response: Response, @Body() body: { password?: unknown; view?: unknown }): void {
    if (!this.guard(request, response)) return;
    const view: DashboardView = body?.view === 'goods' ? 'goods' : 'director';
    const password = typeof body?.password === 'string' ? body.password : '';
    const access = this.accessFor({ password, view });
    if (!access) {
      this.limiter.recordFailure(clientAddress(request));
      this.logger.warn(`Dashboard sign-in refused from ${clientAddress(request)}`);
      return void response.status(401).set(SECURITY_HEADERS).type('html').send(loginPage(true, view));
    }
    response.cookie(access.cookieName, createSession({ secret: sessionSecret(access.stored), now: Date.now() }), { httpOnly: true, secure: true, sameSite: 'lax', path: access.path, maxAge: SESSION_DAYS * 86_400_000 });
    response.redirect(303, VIEW_PATHS[view]);
  }

  @Get('data')
  async dashboardData(@Req() request: Request, @Res() response: Response): Promise<void> {
    await this.sendData({ request, response, view: 'director', build: () => this.data.build() });
  }

  @Get('goods/data')
  async goodsData(@Req() request: Request, @Res() response: Response): Promise<void> {
    await this.sendData({ request, response, view: 'goods', build: () => this.data.buildGoods() });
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

  /** The director's password opens both pages, the goods password only «Товар». */
  private accessFor(params: { password: string; view: DashboardView }): Access | null {
    const { password, view } = params;
    const director = this.appConfig.getMcpOAuthPasswordHash();
    if (director && passwordMatches({ password, stored: director })) return { stored: director, cookieName: SESSION_COOKIE, path: VIEW_PATHS.director };
    const goods = view === 'goods' ? this.appConfig.getGoodsPasswordHash() : null;
    if (goods && passwordMatches({ password, stored: goods })) return { stored: goods, cookieName: GOODS_COOKIE, path: VIEW_PATHS.goods };
    return null;
  }

  private signedIn(params: { request: Request; view: DashboardView }): boolean {
    const valid = (cookieName: string, stored: string | null): boolean =>
      sessionValid({ cookieHeader: params.request.headers.cookie, cookieName, secret: stored ? sessionSecret(stored) : null, now: Date.now() });
    if (valid(SESSION_COOKIE, this.appConfig.getMcpOAuthPasswordHash())) return true;
    return params.view === 'goods' && valid(GOODS_COOKIE, this.appConfig.getGoodsPasswordHash());
  }
}
