import { Module } from '@nestjs/common';

import { BasReadClient } from './bas-read-client.service';
import { McpController } from './mcp.controller';
import { McpService } from './mcp.service';

/** Read-only MCP access to BAS (1С) for another assistant (owner, 2026-12-15); closed until MCP_TOKEN_SHA256 is set. */
@Module({
  controllers: [McpController],
  providers: [BasReadClient, McpService],
})
export class McpModule {}
