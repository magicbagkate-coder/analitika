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
import { createSession, SESSION_COOKIE, SESSION_DAYS, sessionSecret, sessionValid } from './dashboard-session';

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
    if (!this.guard(request, response)) return;
    response.set(SECURITY_HEADERS).type('html').send(this.signedIn(request) ? dashboardPage() : loginPage(false));
  }

  @Post('login')
  login(@Req() request: Request, @Res() response: Response, @Body() body: { password?: unknown }): void {
    if (!this.guard(request, response)) return;
    const stored = this.appConfig.getMcpOAuthPasswordHash();
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!stored || !passwordMatches({ password, stored })) {
      this.limiter.recordFailure(clientAddress(request));
      this.logger.warn(`Dashboard sign-in refused from ${clientAddress(request)}`);
      return void response.status(401).set(SECURITY_HEADERS).type('html').send(loginPage(true));
    }
    response.cookie(SESSION_COOKIE, createSession({ secret: sessionSecret(stored), now: Date.now() }), { httpOnly: true, secure: true, sameSite: 'lax', path: '/dashboard', maxAge: SESSION_DAYS * 86_400_000 });
    response.redirect(303, '/dashboard');
  }

  @Get('data')
  async dashboardData(@Req() request: Request, @Res() response: Response): Promise<void> {
    if (!this.guard(request, response)) return;
    if (!this.signedIn(request)) return void response.status(401).json({ error: 'sign in' });
    response.set(SECURITY_HEADERS).json(await this.data.build());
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

  /** HTTPS and the per-address limits; false when the request was already answered. */
  private guard(request: Request, response: Response): boolean {
    const secure = request.headers['x-forwarded-proto'] === 'https' || LOOPBACK.has(request.socket.remoteAddress ?? '');
    if (!secure) return void response.status(403).send('use HTTPS'), false;
    if (!this.limiter.allow(clientAddress(request))) return void response.status(429).send('too many requests'), false;
    return true;
  }

  private signedIn(request: Request): boolean {
    const stored = this.appConfig.getMcpOAuthPasswordHash();
    return sessionValid({ cookieHeader: request.headers.cookie, secret: stored ? sessionSecret(stored) : null, now: Date.now() });
  }
}
