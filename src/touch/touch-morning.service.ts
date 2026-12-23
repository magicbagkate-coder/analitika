import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { SitniksChatListService } from '../sitniks-chat-list/sitniks-chat-list.service';
import { SitniksChatStatusService } from '../sitniks-chat-status/sitniks-chat-status.service';
import { SitniksEgressService } from '../sitniks-client/sitniks-egress.service';
import { currentSitniksLane } from '../sitniks-client/sitniks-lane';
import { TelegramOwnerBotService } from '../telegram/telegram-owner-bot.service';
import { TelegramService } from '../telegram/telegram.service';
import { listChatsInStatus } from './list-chats-in-status';
import { DELAY_BETWEEN_REQUESTS_MS, FACEBOOK_STATUS, NEW_BOT_STATUS } from './touch.constants';
import { TouchChatService } from './touch-chat.service';
import { TouchCloserService } from './touch-closer.service';
import { sendMissingMediaReport } from './send-missing-media-report';
import { formatMorningSummary, type MorningSummary } from './touch-messages';
import { emptyMissingMedia, hasMissingMedia, recordMissingMedia } from './touch-missing';
import { getClosingCutoff } from './touch-time';
import { pickTouchPacing } from './touch-pacing';
import { runInPool } from './run-in-pool';
import { startOfKyivDayUtc } from '../kyiv-time';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';

type MissingMediaState = ReturnType<typeof emptyMissingMedia>;

/**
 * The 08:00 pass (owner, 2026-11-25). First every chat whose last message came before 22:00 of the previous
 * day is moved to the closed status. Then the rest, which were still talking late in the evening: where a touch
 * already went out and the client stayed silent, the chat is closed too; where none did, the touch is made now and the chat
 * is closed after it (owner, 2026-12-23).
 * The new-bot and Facebook statuses are not touched here, only cleared: every chat whose last message came before
 * today (Kyiv) is closed, so only the current day's chats stay in them (owner, 2026-12-10). Facebook gets no touches
 * at all — Sitniks does not return its bot messages — so it is cleared even though it is not a touch status.
 * In a dry run nothing is changed — the owner only gets the numbers.
 */
@Injectable()
export class TouchMorningService {
  private readonly logger = new Logger(TouchMorningService.name);

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly sitniksChatListService: SitniksChatListService,
    private readonly sitniksChatStatusService: SitniksChatStatusService,
    private readonly touchChatService: TouchChatService,
    private readonly telegramService: TelegramService,
    private readonly ownerBot: TelegramOwnerBotService,
    private readonly egressService: SitniksEgressService,
    private readonly touchCloserService: TouchCloserService,
  ) {}

  async runMorningPass(): Promise<void> {
    const summary: MorningSummary = { closed: 0, touched: 0, failed: 0, dryRun: this.appConfig.getTouchMode() === 'dry-run' };
    const missing = emptyMissingMedia();
    // The new-bot status has its own 20-minute text touch (TouchNewBotService); here it is only cleared of old chats.
    const statuses = this.appConfig.getTouchTargetStatuses();
    for (const status of statuses.filter((item) => item !== NEW_BOT_STATUS)) await this.runStatusPass({ status, summary, missing });
    if (statuses.includes(NEW_BOT_STATUS)) await this.closeChatsBeforeToday({ status: NEW_BOT_STATUS, summary });
    await this.closeChatsBeforeToday({ status: FACEBOOK_STATUS, summary });

    await this.telegramService.sendOwnerMessage(formatMorningSummary(summary));
    if (hasMissingMedia(missing)) await sendMissingMediaReport({ missing, telegramService: this.telegramService, ownerBot: this.ownerBot });
  }

  /** One status: its old chats are closed (never the new-bot ones, owner 2026-11-27) and the recent ones are touched. */
  private async runStatusPass(params: { status: string; summary: MorningSummary; missing: MissingMediaState }): Promise<void> {
    const cutoff = getClosingCutoff(new Date());
    const chats = await listChatsInStatus({ chatListService: this.sitniksChatListService, status: params.status });
    const isOld = (chat: ChatListItem): boolean => new Date(chat.lastMessageCreatedAt).getTime() < cutoff.getTime();
    const closes = params.status !== NEW_BOT_STATUS;

    if (closes) for (const chat of chats.filter(isOld)) await this.closeChat({ chat, summary: params.summary });
    // Three at a time behind the lane's proxy limit, one by one straight from the server (owner, 2026-12-20).
    const { workers } = pickTouchPacing(this.egressService.hasOwnLimit(currentSitniksLane()));
    const recent = chats.filter((item) => !isOld(item));
    await runInPool({ items: recent, workers, job: (chat) => this.handleRecentChat({ chat, summary: params.summary, missing: params.missing, closes }) });
  }

  /** Chats of the status from the previous days are closed; today's stay. */
  private async closeChatsBeforeToday(params: { status: string; summary: MorningSummary }): Promise<void> {
    const todayStart = startOfKyivDayUtc(new Date()).getTime();
    const chats = await listChatsInStatus({ chatListService: this.sitniksChatListService, status: params.status });
    const leftovers = chats.filter((chat) => new Date(chat.lastMessageCreatedAt).getTime() < todayStart);
    for (const chat of leftovers) await this.closeChat({ chat, summary: params.summary });
  }

  private async handleRecentChat(params: { chat: ChatListItem; summary: MorningSummary; missing: MissingMediaState; closes: boolean }): Promise<void> {
    try {
      const result = await this.touchChatService.processChat({ chat: params.chat, pass: 'morning' });
      if (result.touched) params.summary.touched += 1;
      recordMissingMedia({ missing: params.missing, chat: params.chat, result });
      if (result.sent && params.closes) await this.closeTouched({ chat: params.chat, summary: params.summary });
      if (result.hasUnansweredTouch && params.closes) await this.closeChat({ chat: params.chat, summary: params.summary });
    } catch (error) {
      params.summary.failed += 1;
      this.logger.warn(`Morning pass failed for chat ${params.chat.id}: ${(error as Error).message}`);
    }
  }

  private async closeTouched(params: { chat: ChatListItem; summary: MorningSummary }): Promise<void> {
    const outcome = await this.touchCloserService.closeAfterTouch(params.chat);
    if (outcome === 'closed') params.summary.closed += 1;
    if (outcome === 'failed') params.summary.failed += 1;
  }

  private async closeChat(params: { chat: ChatListItem; summary: MorningSummary }): Promise<void> {
    if (params.summary.dryRun) {
      params.summary.closed += 1;
      return;
    }
    try {
      await this.sitniksChatStatusService.changeStatus({ chatId: params.chat.id, status: this.appConfig.getTouchClosedStatus() });
      params.summary.closed += 1;
    } catch (error) {
      params.summary.failed += 1;
      this.logger.warn(`Could not close chat ${params.chat.id}: ${(error as Error).message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, DELAY_BETWEEN_REQUESTS_MS));
  }
}
