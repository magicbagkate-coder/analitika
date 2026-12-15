import { Controller, Delete, Get, HttpCode, Logger, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';

import { AppConfigService } from '../config/app-config.service';
import { AccessLimiter, tokenMatches } from './mcp-access';
import { McpService } from './mcp.service';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
/** Loopback and docker/private networks: a request from there came through our own HTTPS proxy. */
const PRIVATE_ADDRESS = /^(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^::1$/;

/**
 * POST /mcp — the MCP endpoint (Streamable HTTP, JSON answers, no streams). Closed unless MCP_TOKEN_SHA256 is set;
 * a bearer token is required on every request; a plain-HTTP request from outside the server is refused (the token must
 * not travel in the clear: the public HTTPS door belongs in front of this port).
 */
@Controller('mcp')
export class McpController {
  private readonly logger = new Logger(McpController.name);
  private readonly limiter = new AccessLimiter();

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly mcp: McpService,
  ) {}

  @Post()
  @HttpCode(200)
  async receive(@Req() request: Request, @Res() response: Response): Promise<void> {
    const address = this.clientAddress(request);
    if (!this.isSecureTransport(request)) return void response.status(403).json({ error: 'use HTTPS' });
    if (!this.limiter.allow(address)) return void response.status(429).json({ error: 'too many requests' });
    if (!tokenMatches({ header: request.headers.authorization, storedSha256: this.appConfig.getMcpTokenSha256() })) {
      this.limiter.recordFailure(address);
      this.logger.warn(`MCP request refused from ${address}: no valid token`);
      return void response.status(401).set('WWW-Authenticate', 'Bearer').json({ error: 'unauthorized' });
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

  /**
   * Behind the HTTPS proxy every request comes from the proxy's address: limits and lock-outs counted on it would let one
   * attacker lock out every client. From a private address the client is the first X-Forwarded-For entry instead.
   */
  private clientAddress(request: Request): string {
    const socket = request.socket.remoteAddress ?? 'unknown';
    const forwarded = request.headers['x-forwarded-for'];
    const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim();
    return PRIVATE_ADDRESS.test(socket) && first ? first : socket;
  }

  private isSecureTransport(request: Request): boolean {
    return request.headers['x-forwarded-proto'] === 'https' || LOOPBACK.has(request.socket.remoteAddress ?? '');
  }
}
