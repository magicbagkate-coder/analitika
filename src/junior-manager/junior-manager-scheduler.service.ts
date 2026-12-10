import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { AppConfigService } from '../config/app-config.service';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';

import { ReportRunStatusService } from '../report-run-status/report-run-status.service';
import { SitniksChatListService } from '../sitniks-chat-list/sitniks-chat-list.service';
import { listChatsInStatus } from '../touch/list-chats-in-status';
import { ANSWER_WINDOW_MS, JUNIOR_TICK_MS, MAX_CHATS_IN_FLIGHT } from './junior-manager.constants';
import { JuniorManagerChatService } from './junior-manager-chat.service';
import { ReservedStockService } from './reserved-stock.service';
import { ShopKnowledgeService } from './shop-knowledge.service';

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

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly reportRunStatusService: ReportRunStatusService,
    private readonly chatListService: SitniksChatListService,
    private readonly chatService: JuniorManagerChatService,
    private readonly reservedStock: ReservedStockService,
    private readonly knowledge: ShopKnowledgeService,
  ) {}

  onModuleInit(): void {
    const mode = this.appConfig.getJuniorManagerMode();
    if (mode === 'off') {
      this.logger.log('Junior manager is off (JUNIOR_MANAGER_MODE is not dry-run or live)');
      return;
    }
    this.logger.log(`Junior manager starts in "${mode}" mode for "${this.appConfig.getJuniorManagerStatuses().join(', ')}"`);
    setInterval(() => {
      this.tick().catch((error) => this.logger.error(`Junior manager tick failed: ${(error as Error).message}`));
    }, JUNIOR_TICK_MS);
  }

  private async tick(): Promise<void> {
    if (this.running || this.reportRunStatusService.isBusy()) return;
    this.running = true;
    try {
      if (await this.reservedStock.refreshIfStale()) this.knowledge.reload();
      for (const status of this.appConfig.getJuniorManagerStatuses()) await this.runStatus(status);
    } finally {
      this.running = false;
    }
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
        .catch((error: Error) => this.logger.warn(`Junior manager failed on chat ${chat.id}: ${error.message}`))
        .finally(() => this.inFlight.delete(chat.id));
    }
  }
}
