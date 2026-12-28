import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { AppConfigService } from '../config/app-config.service';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';

import { ReportRunStatusService } from '../report-run-status/report-run-status.service';
import { SitniksChatListService } from '../sitniks-chat-list/sitniks-chat-list.service';
import { JuniorChatFeed } from './junior-chat-feed';
import { JUNIOR_DUE_CHECK_MS, JUNIOR_TICK_MS, MAX_CHATS_IN_FLIGHT } from './junior-manager.constants';
import { JuniorManagerChatService } from './junior-manager-chat.service';
import { DiscountSheetService } from './discount-sheet.service';
import { OneCStockService } from './onec-stock.service';
import { ReservedStockService } from './reserved-stock.service';
import { ShopKnowledgeService } from './shop-knowledge.service';
import { SitniksClientService } from '../sitniks-client/sitniks-client.service';
import { runInSitniksLane } from '../sitniks-client/sitniks-lane';

const MAX_TRIES = 3;

/**
 * The agent's clock (owner, 2026-12-10): once a minute it looks at the chats of its statuses (the test status first)
 * that were active within the Meta window. Off unless JUNIOR_MANAGER_MODE is set; without a working proxy of its own it yields
 * while the report runs, because both then share the server's one address.
 */
@Injectable()
export class JuniorManagerSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(JuniorManagerSchedulerService.name);
  private running = false;
  private hasReserve = false;
  private readonly feeds = new Map<string, JuniorChatFeed>();
  private readonly inFlight = new Set<string>();
  /** Failed tries per chat state: a few retries for a passing hiccup, then a person takes over (owner, 2026-12-10). */
  private readonly failures = new Map<string, { state: string; count: number }>();

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly reportRunStatusService: ReportRunStatusService,
    private readonly chatListService: SitniksChatListService,
    private readonly chatService: JuniorManagerChatService,
    private readonly reservedStock: ReservedStockService,
    private readonly knowledge: ShopKnowledgeService,
    private readonly oneCStock: OneCStockService,
    private readonly discountSheet: DiscountSheetService,
    private readonly sitniksClient: SitniksClientService,
  ) {}

  onModuleInit(): void {
    const mode = this.appConfig.getJuniorManagerMode();
    if (mode === 'off') {
      this.logger.log('Junior manager is off (JUNIOR_MANAGER_MODE is not dry-run or live)');
      return;
    }
    this.logger.log(`Junior manager starts in "${mode}" mode for "${this.appConfig.getJuniorManagerStatuses().join(', ')}"`);
    setInterval(() => {
      runInSitniksLane('junior', () => this.tick()).catch((error) => this.logger.error(`Junior manager tick failed: ${(error as Error).message}`));
    }, JUNIOR_TICK_MS);
    // A chat whose moment has come does not wait for the next look at the list (2026-12-28: up to 8 s of silence for nothing).
    setInterval(() => void runInSitniksLane('junior', async () => this.startDueChats()), JUNIOR_DUE_CHECK_MS);
  }

  private canWork(): boolean {
    return !this.reportRunStatusService.isBusy() || this.sitniksClient.hasWorkingProxy('junior');
  }

  private async tick(): Promise<void> {
    if (this.running || !this.canWork()) return;
    this.running = true;
    try {
      // Only the first reading of the open orders is waited for: without it she could offer a bag that is already sold.
      if (!this.hasReserve && (await this.reservedStock.refreshIfStale())) this.knowledge.reload();
      this.hasReserve = true;
      this.refreshShopDataInBackground();
      for (const status of this.appConfig.getJuniorManagerStatuses()) await this.runStatus(status);
    } finally {
      this.running = false;
    }
  }

  /** The 1С list takes ~25 s and the open orders several more: they must not hold the chats back, so they load on the side and the products are rebuilt when they land. */
  private refreshShopDataInBackground(): void {
    Promise.all([this.oneCStock.refreshIfStale(), this.discountSheet.refreshIfStale(), this.reservedStock.refreshIfStale()])
      .then((changed) => (changed.includes(true) ? this.knowledge.reload() : undefined))
      .catch((error: Error) => this.logger.warn(`Shop data refresh failed: ${error.message}`));
  }

  private async onFailure(params: { feed: JuniorChatFeed; chat: ChatListItem; error: Error }): Promise<void> {
    const { feed, chat, error } = params;
    const state = `${chat.lastMessageCreatedAt}|${chat.tags.join(',')}`;
    const known = this.failures.get(chat.id);
    const count = known?.state === state ? known.count + 1 : 1;
    this.failures.set(chat.id, { state, count });
    this.logger.warn(`Junior manager failed on chat ${chat.id} (try ${count}/${MAX_TRIES}): ${error.message}`);
    feed.lookAgainAt(chat, Date.now() + JUNIOR_TICK_MS);
    if (count < MAX_TRIES) return;
    // Each try costs money: after the last one the chat waits for a person instead of being retried every 15 s.
    feed.settle(chat);
    await this.chatService.giveUp({ chat, reason: error.message }).catch((notifyError: Error) => this.logger.warn(`Could not hand chat ${chat.id} over: ${notifyError.message}`));
  }

  private async runStatus(status: string): Promise<void> {
    const feed = this.feeds.get(status) ?? new JuniorChatFeed(this.chatListService, status);
    this.feeds.set(status, feed);
    await feed.refresh(Date.now());
    this.startDueChats();
  }

  /** Each chat runs on its own: a slow photo recognition in one chat must not hold up the others (2026-12-10). */
  private startDueChats(): void {
    if (!this.hasReserve || !this.canWork()) return;
    this.feeds.forEach((feed) => {
      const waiting = feed.due(Date.now()).filter((item) => !this.inFlight.has(item.id));
      waiting.slice(0, Math.max(0, MAX_CHATS_IN_FLIGHT - this.inFlight.size)).forEach((chat) => this.startChat(feed, chat));
    });
  }

  private startChat(feed: JuniorChatFeed, chat: ChatListItem): void {
    this.inFlight.add(chat.id);
    this.chatService
      .handleChat(chat)
      .then((lookAgainInMs) => (lookAgainInMs === null ? feed.settle(chat) : feed.lookAgainAt(chat, Date.now() + lookAgainInMs)))
      .catch((error: Error) => this.onFailure({ feed, chat, error }))
      .finally(() => this.inFlight.delete(chat.id));
  }
}
