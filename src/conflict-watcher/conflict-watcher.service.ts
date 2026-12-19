import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ClaudeSynthesisService } from '../claude/claude-synthesis.service';
import { TARGET_STATUS } from '../evaluation/evaluation.constants';
import { ReportRunStatusService } from '../report-run-status/report-run-status.service';
import { SitniksChatListService } from '../sitniks-chat-list/sitniks-chat-list.service';
import { SitniksChatMessagesService } from '../sitniks-chat-messages/sitniks-chat-messages.service';
import { SitniksChatUpdateService } from '../sitniks-chat-update/sitniks-chat-update.service';
import { TelegramService } from '../telegram/telegram.service';
import { formatConflictAlert } from './conflict-watcher-formatter';
import { buildConflictAlertTag, hasConflictSignal, needsConflictAlert, withoutConflictAlertTags } from './conflict-watcher.constants';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';
import { runInSitniksLane } from '../sitniks-client/sitniks-lane';

const POLL_INTERVAL_MS = 10 * 60 * 1000;
// Wider than POLL_INTERVAL_MS so a slow cycle (rate limits, a hung request) can't skip a chat.
const LOOKBACK_MS = 20 * 60 * 1000;
const DELAY_BETWEEN_REQUESTS_MS = 1500;

/**
 * Sitniks has no webhooks, so this polls every ~10 minutes for an explicit client conflict on any
 * currently open "Вибір товару" chat — owner's rule (2026-09-15): a real conflict/complaint must be
 * reported immediately, not wait for the 15:45/23:45 report or its 1.5h quiet gate (see
 * StatusReportService.isQuietLongEnough, which deliberately skips still-active chats).
 *
 * Two-stage, same accuracy principle as ClaudeSynthesisService: a free keyword pre-filter on the
 * newest client message (hasConflictSignal) decides whether it's even worth a Claude call, then
 * verifyCriticalChat re-reads the full recent transcript before anything is actually sent to
 * Telegram — a keyword hit alone isn't proof, e.g. "не потрібно" alone is a normal decline.
 */
@Injectable()
export class ConflictWatcherService implements OnModuleInit {
  private readonly logger = new Logger(ConflictWatcherService.name);

  constructor(
    private readonly sitniksChatListService: SitniksChatListService,
    private readonly sitniksChatMessagesService: SitniksChatMessagesService,
    private readonly sitniksChatUpdateService: SitniksChatUpdateService,
    private readonly claudeSynthesisService: ClaudeSynthesisService,
    private readonly telegramService: TelegramService,
    private readonly reportRunStatusService: ReportRunStatusService,
  ) {}

  onModuleInit(): void {
    setInterval(() => {
      runInSitniksLane('reports', () => this.pollAndAlert()).catch((error) => this.logger.error(`Conflict watch failed: ${(error as Error).message}`));
    }, POLL_INTERVAL_MS);
  }

  /**
   * Skips the whole cycle — no Sitniks calls at all — while the twice-daily report is running.
   * Contractor's rule (2026-09-16): Node is single-threaded and the two independent timers hitting
   * the same Sitniks API caused a confirmed 429 collision (2026-09-15); while the report runs,
   * nothing else should touch that API. Checked once per 10-minute tick, not awaited against the
   * report's own promise, so a crash in either one can't wedge the other.
   */
  async pollAndAlert(): Promise<void> {
    if (this.reportRunStatusService.isBusy()) {
      this.logger.log('Skipping conflict poll — twice-daily report is currently running');
      return;
    }

    const chats = await this.fetchRecentlyActiveChats();

    for (const chat of chats) {
      await this.tryCheckOneChat(chat);
      await this.delay(DELAY_BETWEEN_REQUESTS_MS);
    }
  }

  private async fetchRecentlyActiveChats(): Promise<ChatListItem[]> {
    const startDate = new Date(Date.now() - LOOKBACK_MS).toISOString();
    const response = await this.sitniksChatListService.listChats({ status: TARGET_STATUS, startDate, limit: 50 });
    return response.data;
  }

  /** One chat's Sitniks/Claude hiccup shouldn't stop the rest of the poll cycle. */
  private async tryCheckOneChat(chat: ChatListItem): Promise<void> {
    try {
      await this.checkOneChat(chat);
    } catch (error) {
      this.logger.warn(`Could not check chat ${chat.id} for conflict: ${(error as Error).message}`);
    }
  }

  private async checkOneChat(chat: ChatListItem): Promise<void> {
    const messagesResponse = await this.sitniksChatMessagesService.listMessages({ chatId: chat.id, limit: 20 });
    const latestMessage = messagesResponse.data[0];
    if (!latestMessage || latestMessage.managerName) return;
    if (!hasConflictSignal(latestMessage.text)) return;
    if (!needsConflictAlert(chat.tags, latestMessage.id)) return;

    const clientName = chat.userNickName ?? chat.userName;
    // verifyPossibleConflict, not verifyCriticalChat — that call answers a broader "is this critical
    // for any reason" question (missed deal, unanswered promise, ...) and could produce a false
    // "🚨 Конфликт" alert for a chat that's critical but not actually a communication conflict (real
    // bug, 2026-09-16). Here we only have a raw keyword hit (hasConflictSignal, deliberately
    // over-inclusive), so Claude must be free to look at the full transcript and return an empty
    // string for a false positive.
    const description = await this.claudeSynthesisService.verifyPossibleConflict(clientName, messagesResponse.data);
    if (description.length > 0) await this.sendAlert(clientName, description);
    await this.markAlerted(chat, latestMessage.id);
  }

  private async sendAlert(clientName: string, description: string): Promise<void> {
    try {
      await this.telegramService.sendMessage(formatConflictAlert(clientName, description));
    } catch (error) {
      this.logger.warn(`Could not send conflict alert for ${clientName}: ${(error as Error).message}`);
    }
  }

  private async markAlerted(chat: ChatListItem, messageId: string): Promise<void> {
    const tags = [...withoutConflictAlertTags(chat.tags), buildConflictAlertTag(messageId)];
    await this.sitniksChatUpdateService.updateChat({ chatId: chat.id, tags });
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
