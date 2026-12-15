import { Module } from '@nestjs/common';

import { BasReadClient } from './bas-read-client.service';
import { McpController } from './mcp.controller';
import { McpService } from './mcp.service';
import { OAuthController } from './oauth/oauth.controller';
import { OAuthStoreService } from './oauth/oauth-store.service';

/** Read-only MCP access to BAS (1С) for another assistant (owner, 2026-12-15); a static token for Codex, OAuth for ChatGPT. */
@Module({
  controllers: [McpController, OAuthController],
  providers: [BasReadClient, McpService, OAuthStoreService],
})
export class McpModule {}
