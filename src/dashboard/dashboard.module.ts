import { Module } from '@nestjs/common';

import { McpModule } from '../mcp/mcp.module';
import { DashboardController } from './dashboard.controller';

/** The director's live page at /dashboard (2026-12-15): the same sources ChatGPT reads through MCP. */
@Module({
  imports: [McpModule],
  controllers: [DashboardController],
})
export class DashboardModule {}
