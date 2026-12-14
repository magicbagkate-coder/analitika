import { Module } from '@nestjs/common';
import { SitniksChatMessagesModule } from '../sitniks-chat-messages/sitniks-chat-messages.module';
import { TouchLogModule } from '../touch-log/touch-log.module';
import { TouchVideoLibraryModule } from '../touch-video-library/touch-video-library.module';
import { TouchStatsSheetWriter } from './touch-stats-sheet.writer';
import { TouchStatsService } from './touch-stats.service';

/** The daily touch statistics in the owner's spreadsheet; run by the touch bot's clock (TouchSchedulerService). */
@Module({
  imports: [SitniksChatMessagesModule, TouchLogModule, TouchVideoLibraryModule],
  providers: [TouchStatsSheetWriter, TouchStatsService],
  exports: [TouchStatsService],
})
export class TouchStatsModule {}
