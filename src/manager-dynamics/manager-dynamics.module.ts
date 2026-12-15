import { Module } from '@nestjs/common';

import { TelegramModule } from '../telegram/telegram.module';
import { DynamicsSheetWriter } from './dynamics-sheet.writer';
import { ManagerDynamicsService } from './manager-dynamics.service';

/** Screenshots of the managers' money figures, sent by the owner to the bot, into the sheet (2026-12-15). */
@Module({
  imports: [TelegramModule],
  providers: [DynamicsSheetWriter, ManagerDynamicsService],
})
export class ManagerDynamicsModule {}
