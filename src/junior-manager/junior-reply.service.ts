import { Injectable, Logger } from '@nestjs/common';

import type { JuniorReply, ReplyToClientParams } from '../claude/claude-junior-manager.service';

import { ClaudeJuniorManagerService } from '../claude/claude-junior-manager.service';
import { AppConfigService } from '../config/app-config.service';
import { GeminiJuniorManagerService } from '../gemini/gemini-junior-manager.service';

/**
 * Picks who writes Alina's reply (JUNIOR_REPLY_PROVIDER). Gemini Flash-Lite when chosen (owner, 2026-12-14, after
 * the blind test); if Gemini fails, Claude answers the same turn, so the client always gets a reply.
 */
@Injectable()
export class JuniorReplyService {
  private readonly logger = new Logger(JuniorReplyService.name);

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly claude: ClaudeJuniorManagerService,
    private readonly gemini: GeminiJuniorManagerService,
  ) {}

  async replyToClient(params: ReplyToClientParams): Promise<JuniorReply> {
    if (this.appConfig.getJuniorReplyProvider() !== 'gemini') return this.claude.replyToClient(params);
    try {
      return await this.gemini.replyToClient(params);
    } catch (error) {
      this.logger.warn(`Gemini reply failed, Claude answers instead: ${(error as Error).message}`);
      return this.claude.replyToClient(params);
    }
  }
}
