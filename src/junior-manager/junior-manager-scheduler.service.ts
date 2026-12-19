import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { AppConfigService } from '../config/app-config.service';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';

import { ReportRunStatusService } from '../report-run-status/report-run-status.service';
import { SitniksChatListService } from '../sitniks-chat-list/sitniks-chat-list.service';
import { listChatsInStatus } from '../touch/list-chats-in-status';
import { ANSWER_WINDOW_MS, JUNIOR_TICK_MS, MAX_CHATS_IN_FLIGHT } from './junior-manager.constants';

const MAX_TRIES = 3;
import { JuniorManagerChatService } from './junior-manager-chat.service';
import { DiscountSheetService } from './discount-sheet.service';
import { OneCStockService } from './onec-stock.service';
import { ReservedStockService } from './reserved-stock.service';
import { ShopKnowledgeService } from './shop-knowledge.service';
import { runInSitniksLane } from '../sitniks-client/sitniks-lane';

/**
 * The agent's clock (owner, 2026-12-10): once a minute it looks at the chats of its statuses (the test status first)
 * that were active within the Meta window. Off unless JUNIOR_MANAGER_MODE is set; it yields while the report runs.
 */
@Injectable()
export class JuniorManagerSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(JuniorManagerSchedulerService.name);
  private running = false;
  /** The last message time of each chat that needed nothing more: unchanged chats are not read again (owner: «надо быстро»). */
  private readonly settledAt = new Map<string, string>();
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
  }

  private async tick(): Promise<void> {
    if (this.running || this.reportRunStatusService.isBusy()) return;
    this.running = true;
    try {
      if (await this.reservedStock.refreshIfStale()) this.knowledge.reload();
      this.refreshOneCInBackground();
      for (const status of this.appConfig.getJuniorManagerStatuses()) await this.runStatus(status);
    } finally {
      this.running = false;
    }
  }

  /** The 1С list takes ~25 s: it must not hold the chats back, so it loads on the side and the products are rebuilt when it lands. */
  private refreshOneCInBackground(): void {
    Promise.all([this.oneCStock.refreshIfStale(), this.discountSheet.refreshIfStale()])
      .then((changed) => (changed.includes(true) ? this.knowledge.reload() : undefined))
      .catch((error: Error) => this.logger.warn(`1С refresh failed: ${error.message}`));
  }

  private async onFailure(params: { chat: ChatListItem; state: string; error: Error }): Promise<void> {
    const { chat, state, error } = params;
    const known = this.failures.get(chat.id);
    const count = known?.state === state ? known.count + 1 : 1;
    this.failures.set(chat.id, { state, count });
    this.logger.warn(`Junior manager failed on chat ${chat.id} (try ${count}/${MAX_TRIES}): ${error.message}`);
    if (count < MAX_TRIES) return;
    // Each try costs money: after the last one the chat waits for a person instead of being retried every 15 s.
    this.settledAt.set(chat.id, state);
    await this.chatService.giveUp({ chat, reason: error.message }).catch((notifyError: Error) => this.logger.warn(`Could not hand chat ${chat.id} over: ${notifyError.message}`));
  }

  private async runStatus(status: string): Promise<void> {
    const chats = await listChatsInStatus({ chatListService: this.chatListService, status, lastMessageAfter: new Date(Date.now() - ANSWER_WINDOW_MS) });
    // Each chat runs on its own: a slow photo recognition in one chat must not hold up the others (2026-12-10).
    // Tags are part of the key: taking a handoff tag off must wake the chat without a new message (2026-12-10).
    const stateOf = (item: ChatListItem): string => `${item.lastMessageCreatedAt}|${item.tags.join(',')}`;
    const due = chats.filter((item) => this.settledAt.get(item.id) !== stateOf(item) && !this.inFlight.has(item.id));
    for (const chat of due.slice(0, Math.max(0, MAX_CHATS_IN_FLIGHT - this.inFlight.size))) {
      this.inFlight.add(chat.id);
      this.chatService
        .handleChat(chat)
        .then((settled) => settled && this.settledAt.set(chat.id, stateOf(chat)))
        .catch((error: Error) => this.onFailure({ chat, state: stateOf(chat), error }))
        .finally(() => this.inFlight.delete(chat.id));
    }
  }
}
