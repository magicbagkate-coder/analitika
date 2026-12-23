import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { SitniksChatListService } from '../sitniks-chat-list/sitniks-chat-list.service';
import { SitniksEgressService } from '../sitniks-client/sitniks-egress.service';
import { currentSitniksLane } from '../sitniks-client/sitniks-lane';
import { TelegramOwnerBotService } from '../telegram/telegram-owner-bot.service';
import { TelegramService } from '../telegram/telegram.service';
import { listChatsInStatus } from './list-chats-in-status';
import { ChatReadMemo } from './chat-read-memo';
import { MAX_TOUCH_AGE_HOURS, NEW_BOT_STATUS } from './touch.constants';
import { TouchChatService } from './touch-chat.service';
import { TouchCloserService } from './touch-closer.service';
import { sendMissingMediaReport } from './send-missing-media-report';
import { emptyMissingMedia, hasMissingMedia, recordMissingMedia } from './touch-missing';
import { pickTouchPacing } from './touch-pacing';
import { runInPool } from './run-in-pool';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';
import type { MissingMedia } from './touch-messages';

const HOUR_MS = 60 * 60 * 1000;

type TickCounts = { read: number; failed: number };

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
    private readonly egressService: SitniksEgressService,
    private readonly touchCloserService: TouchCloserService,
  ) {}

  async runTick(): Promise<void> {
    const chats: ChatListItem[] = [];
    // The new-bot status has its own 20-minute text touch (TouchNewBotService).
    for (const status of this.appConfig.getTouchTargetStatuses().filter((item) => item !== NEW_BOT_STATUS)) {
      const inStatus = await listChatsInStatus({ chatListService: this.sitniksChatListService, status, lastMessageAfter: new Date(Date.now() - MAX_TOUCH_AGE_HOURS * HOUR_MS) });
      chats.push(...inStatus);
    }

    const missing = emptyMissingMedia();
    const counts: TickCounts = { read: 0, failed: 0 };
    const pacing = pickTouchPacing(this.egressService.hasOwnLimit(currentSitniksLane()));
    const due = chats.filter((chat) => !this.memo.isSettled(chat, Date.now()));
    await runInPool({
      items: due,
      workers: pacing.workers,
      job: async (chat) => {
        await this.lookAt({ chat, counts, missing });
        if (pacing.pauseMs > 0) await this.pause(pacing.pauseMs);
      },
    });

    this.logger.log(`Touch check done: ${chats.length} chats, ${counts.read} read, ${counts.failed} failed`);
    if (hasMissingMedia(missing)) await sendMissingMediaReport({ missing, telegramService: this.telegramService, ownerBot: this.ownerBot });
  }

  private async lookAt(params: { chat: ChatListItem; counts: TickCounts; missing: MissingMedia }): Promise<void> {
    const { chat, counts, missing } = params;
    counts.read += 1;
    try {
      const result = await this.touchChatService.processChat({ chat, pass: 'regular' });
      if (result.settled) this.memo.settle(chat, result.recheckAt ?? null);
      else this.memo.forget(chat);
      recordMissingMedia({ missing, chat, result });
      if (result.sent) await this.touchCloserService.closeAfterTouch(chat);
    } catch (error) {
      counts.failed += 1;
      this.logger.warn(`Touch check failed for chat ${chat.id}: ${(error as Error).message}`);
    }
  }

  private pause(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
