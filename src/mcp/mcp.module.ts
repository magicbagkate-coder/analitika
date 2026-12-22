import { Module } from '@nestjs/common';

import { BasReadClient } from './bas-read-client.service';
import { McpController } from './mcp.controller';
import { ManagerMetricsService } from './manager-metrics.service';
import { McpService } from './mcp.service';
import { SheetReaderService } from './sheets/sheet-reader.service';
import { OAuthController } from './oauth/oauth.controller';
import { OAuthStoreService } from './oauth/oauth-store.service';
import { DashboardDataService } from '../dashboard/dashboard-data.service';
import { DashboardPanelsService } from '../dashboard/dashboard-panels.service';
import { ProductPhotosService } from '../dashboard/product-photos.service';
import { OneCSalesModule } from '../onec-sales/onec-sales.module';

/** Read-only MCP access to BAS (1С) for another assistant (owner, 2026-12-15); a static token for Codex, OAuth for ChatGPT. */
@Module({
  imports: [OneCSalesModule],
  controllers: [McpController, OAuthController],
  providers: [BasReadClient, McpService, OAuthStoreService, SheetReaderService, ManagerMetricsService, DashboardDataService, DashboardPanelsService, ProductPhotosService],
  exports: [DashboardDataService, DashboardPanelsService],
})
export class McpModule {}
