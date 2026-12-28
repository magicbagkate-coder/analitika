import { Module } from '@nestjs/common';

import { ClaudeModule } from '../claude/claude.module';
import { GeminiModule } from '../gemini/gemini.module';
import { MistralModule } from '../mistral/mistral.module';
import { ReportRunStatusModule } from '../report-run-status/report-run-status.module';
import { SitniksChatListModule } from '../sitniks-chat-list/sitniks-chat-list.module';
import { SitniksChatMessagesModule } from '../sitniks-chat-messages/sitniks-chat-messages.module';
import { SitniksChatSendModule } from '../sitniks-chat-send/sitniks-chat-send.module';
import { SitniksChatUpdateModule } from '../sitniks-chat-update/sitniks-chat-update.module';
import { SitniksClientModule } from '../sitniks-client/sitniks-client.module';
import { SitniksOrdersModule } from '../sitniks-orders/sitniks-orders.module';
import { TelegramModule } from '../telegram/telegram.module';
import { TouchVideoLibraryModule } from '../touch-video-library/touch-video-library.module';
import { JuniorManagerChatService } from './junior-manager-chat.service';
import { ClientImagesService } from './client-images.service';
import { JuniorReplyPlannerService } from './junior-reply-planner.service';
import { JuniorReplyService } from './junior-reply.service';
import { ModelRecognitionService } from './model-recognition.service';
import { PictureSearchService } from './picture-search.service';
import { JuniorManagerSchedulerService } from './junior-manager-scheduler.service';
import { JuniorManagerSenderService } from './junior-manager-sender.service';
import { DiscountSheetService } from './discount-sheet.service';
import { OneCStockService } from './onec-stock.service';
import { ReservedStockService } from './reserved-stock.service';
import { ShopKnowledgeService } from './shop-knowledge.service';
import { StockUploadService } from './stock-upload.service';
import { TwinCheckService } from './twin-check.service';

/** The junior-manager agent «Аліна» (owner, 2026-12-10): answers clients up to the order form, see JuniorManagerSchedulerService. */
@Module({
  imports: [ClaudeModule, GeminiModule, MistralModule, ReportRunStatusModule, SitniksChatListModule, SitniksChatMessagesModule, SitniksChatSendModule, SitniksChatUpdateModule, SitniksClientModule, SitniksOrdersModule, TelegramModule, TouchVideoLibraryModule],
  providers: [ClientImagesService, DiscountSheetService, JuniorReplyPlannerService, JuniorReplyService, ModelRecognitionService, OneCStockService, PictureSearchService, ReservedStockService, ShopKnowledgeService, JuniorManagerSenderService, JuniorManagerChatService, JuniorManagerSchedulerService, StockUploadService, TwinCheckService],
})
export class JuniorManagerModule {}
