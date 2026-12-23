import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { SitniksChatStatusService } from '../sitniks-chat-status/sitniks-chat-status.service';
import { startOfKyivDayUtc } from '../kyiv-time';
import { TEST_STATUS } from './touch.constants';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';

export type CloseResult = 'closed' | 'kept' | 'failed';

/**
 * Closes a chat left over from the previous day's evening once its touch has gone out (owner, 2026-12-23: «когда ты делаешь
 * касание утром, их переводить в завершенные»). A client who answers later comes back as a new chat by herself. A chat
 * with a message of today stays open. A failure is only logged: the 08:00 pass of the next day closes it.
 */
@Injectable()
export class TouchCloserService {
  private readonly logger = new Logger(TouchCloserService.name);

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly sitniksChatStatusService: SitniksChatStatusService,
  ) {}

  /** `chat` is the list item read before the touch, so its last message is the one the touch followed. */
  async closeAfterTouch(chat: ChatListItem): Promise<CloseResult> {
    const isLeftOver = new Date(chat.lastMessageCreatedAt).getTime() < startOfKyivDayUtc(new Date()).getTime();
    if (!isLeftOver || chat.status === TEST_STATUS) return 'kept';
    try {
      await this.sitniksChatStatusService.changeStatus({ chatId: chat.id, status: this.appConfig.getTouchClosedStatus() });
      this.logger.log(`Chat ${chat.id} of the previous day closed after its touch`);
      return 'closed';
    } catch (error) {
      this.logger.warn(`Could not close chat ${chat.id} after its touch: ${(error as Error).message}`);
      return 'failed';
    }
  }
}
