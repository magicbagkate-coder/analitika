import { Controller, Delete, Get, HttpCode, Logger, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';

import { AppConfigService } from '../config/app-config.service';
import { clientAddress } from './client-address';
import { AccessLimiter, tokenMatches } from './mcp-access';
import { bearerChallenge, publicUrls } from './oauth/oauth-public';
import { OAuthStoreService } from './oauth/oauth-store.service';
import { McpService } from './mcp.service';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/**
 * POST /mcp — the MCP endpoint (Streamable HTTP, JSON answers, no streams). A bearer token is required: the static one
 * (MCP_TOKEN_SHA256) or an OAuth access token (ChatGPT, 2026-12-15); a 401 points ChatGPT at the OAuth metadata. A token is required on every request; a plain-HTTP request from outside the server is refused (the token must
 * not travel in the clear: the public HTTPS door belongs in front of this port).
 */
/** What the refused request carried, without the token itself. */
function describeAuthorization(header: string | undefined): string {
  if (!header) return 'no Authorization header';
  if (!header.startsWith('Bearer ')) return 'not a Bearer header';
  return `unknown or expired Bearer token (${header.length - 7} chars)`;
}

@Controller('mcp')
export class McpController {
  private readonly logger = new Logger(McpController.name);
  private readonly limiter = new AccessLimiter();

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly mcp: McpService,
    private readonly oauth: OAuthStoreService,
  ) {}

  @Post()
  @HttpCode(200)
  async receive(@Req() request: Request, @Res() response: Response): Promise<void> {
    const address = clientAddress(request);
    if (!this.isSecureTransport(request)) return void response.status(403).json({ error: 'use HTTPS' });
    if (!this.limiter.allow(address)) return void response.status(429).json({ error: 'too many requests' });
    if (!this.isAuthorized(request.headers.authorization)) {
      // A request without any token guesses nothing (ChatGPT probes this way before it signs in): only a wrong token counts towards the lock-out.
      if (request.headers.authorization) this.limiter.recordFailure(address);
      this.logger.warn(`MCP request refused from ${address}: ${describeAuthorization(request.headers.authorization)}, method ${String((request.body as { method?: unknown } | undefined)?.method)}, agent ${String(request.headers['user-agent']).slice(0, 60)}`);
      return void response.status(401).set('WWW-Authenticate', bearerChallenge(publicUrls(this.appConfig.getMcpPublicBaseUrl()))).json({ error: 'unauthorized' });
    }
    const answer = await this.mcp.handleMessage(request.body);
    if (answer === null) return void response.status(202).end();
    response.status(200).json(answer);
  }

  /** No server-initiated stream: a client that tries to open one is told so. */
  @Get()
  @HttpCode(405)
  notAStream(@Res() response: Response): void {
    response.status(405).set('Allow', 'POST').json({ error: 'POST only' });
  }

  @Delete()
  @HttpCode(405)
  noSessions(@Res() response: Response): void {
    response.status(405).set('Allow', 'POST').json({ error: 'sessions are not used' });
  }

  /** Either the owner's static token (Codex and tests) or a live OAuth access token issued for this resource (ChatGPT). */
  private isAuthorized(header: string | undefined): boolean {
    if (tokenMatches({ header, storedSha256: this.appConfig.getMcpTokenSha256() })) return true;
    const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : '';
    return token.length > 0 && this.oauth.verifyAccess({ token, resource: publicUrls(this.appConfig.getMcpPublicBaseUrl()).resource });
  }

  private isSecureTransport(request: Request): boolean {
    return request.headers['x-forwarded-proto'] === 'https' || LOOPBACK.has(request.socket.remoteAddress ?? '');
  }
}
