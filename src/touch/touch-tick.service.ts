import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { SitniksChatListService } from '../sitniks-chat-list/sitniks-chat-list.service';
import { TelegramOwnerBotService } from '../telegram/telegram-owner-bot.service';
import { TelegramService } from '../telegram/telegram.service';
import { listChatsInStatus } from './list-chats-in-status';
import { ChatReadMemo } from './chat-read-memo';
import { DELAY_BETWEEN_REQUESTS_MS, MAX_TOUCH_AGE_HOURS, NEW_BOT_STATUS } from './touch.constants';
import { TouchChatService } from './touch-chat.service';
import { sendMissingMediaReport } from './send-missing-media-report';
import { emptyMissingMedia, hasMissingMedia, recordMissingMedia } from './touch-missing';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';

const HOUR_MS = 60 * 60 * 1000;

/**
 * The 10-minute check: every chat of the target status that had a message in the last day is looked at once.
 * Older chats cannot be touched anyway (see decideTouch) — the morning pass closes them.
 */
@Injectable()
export class TouchTickService {
  private readonly logger = new Logger(TouchTickService.name);
  /** Chats a look settled: not read again until they change (2026-12-19, Sitniks rate limit). */
  private readonly memo = new ChatReadMemo();

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly sitniksChatListService: SitniksChatListService,
    private readonly touchChatService: TouchChatService,
    private readonly telegramService: TelegramService,
    private readonly ownerBot: TelegramOwnerBotService,
  ) {}

  async runTick(): Promise<void> {
    const chats: ChatListItem[] = [];
    // The new-bot status has its own 20-minute text touch (TouchNewBotService).
    for (const status of this.appConfig.getTouchTargetStatuses().filter((item) => item !== NEW_BOT_STATUS)) {
      const inStatus = await listChatsInStatus({ chatListService: this.sitniksChatListService, status, lastMessageAfter: new Date(Date.now() - MAX_TOUCH_AGE_HOURS * HOUR_MS) });
      chats.push(...inStatus);
    }

    const missing = emptyMissingMedia();
    let failed = 0;
    let readCount = 0;
    for (const chat of chats) {
      if (this.memo.isSettled(chat, Date.now())) continue;
      readCount++;
      try {
        const result = await this.touchChatService.processChat({ chat, pass: 'regular' });
        if (result.settled) this.memo.settle(chat, result.recheckAt ?? null);
        else this.memo.forget(chat);
        recordMissingMedia({ missing, chat, result });
      } catch (error) {
        failed += 1;
        this.logger.warn(`Touch check failed for chat ${chat.id}: ${(error as Error).message}`);
      }
      await this.pause(DELAY_BETWEEN_REQUESTS_MS);
    }

    this.logger.log(`Touch check done: ${chats.length} chats, ${readCount} read, ${failed} failed`);
    if (hasMissingMedia(missing)) await sendMissingMediaReport({ missing, telegramService: this.telegramService, ownerBot: this.ownerBot });
  }

  private pause(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
