import { Injectable, Logger } from '@nestjs/common';
import { SitniksChatMessagesService } from '../sitniks-chat-messages/sitniks-chat-messages.service';
import { TouchLogService } from '../touch-log/touch-log.service';
import { TEST_STATUS } from '../touch/touch.constants';
import { TouchVideoLibraryService } from '../touch-video-library/touch-video-library.service';
import { buildMissingVideoRows } from './missing-video-rows';
import { findTouchOutcome, needsOutcomeCheck } from './touch-outcome';
import { buildTouchStatsRows, buildWeeklyStatsRows } from './touch-stats-rows';
import { TouchStatsSheetWriter } from './touch-stats-sheet.writer';
import { DELAY_BETWEEN_CHATS_MS, MAX_MESSAGE_PAGES, MESSAGES_PAGE_SIZE, TOUCH_STATS_MISSING_TAB, TOUCH_STATS_TAB, TOUCH_STATS_WEEK_TAB } from './touch-stats.constants';
import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';
import type { TouchAttemptEntity } from '../touch-log/touch-attempt.entity';

type SentTouch = TouchAttemptEntity & { touchedAt: Date };

/**
 * The daily touch statistics (owner, 2026-12-02): looks at every touch of the last week for the client's answer and
 * for an order (the client's payment receipt), saves what it found, then rewrites the owner's spreadsheet from the whole touch journal.
 * Orders come days after a touch and the chat's status is closed in the morning anyway, so the dialog is the source.
 */
@Injectable()
export class TouchStatsService {
  private readonly logger = new Logger(TouchStatsService.name);

  constructor(
    private readonly touchLogService: TouchLogService,
    private readonly messagesService: SitniksChatMessagesService,
    private readonly sheetWriter: TouchStatsSheetWriter,
    private readonly videoLibraryService: TouchVideoLibraryService,
  ) {}

  /**
   * Throws only if the spreadsheet cannot be written; a chat that fails is checked again next time. When `shouldStop`
   * says so (the twice-daily report has started), the remaining chats wait for the next refresh and the sheet is written as is.
   */
  async refresh(params: { shouldStop: () => boolean } = { shouldStop: () => false }): Promise<void> {
    const now = new Date();
    const touches = (await this.touchLogService.findSentTouches()).filter((touch): touch is SentTouch => touch.touchedAt !== null && touch.sourceStatus !== TEST_STATUS);
    const toCheck = touches.filter((touch) => needsOutcomeCheck(touch));
    for (const [index, touch] of toCheck.entries()) {
      if (params.shouldStop()) {
        this.logger.log(`Touch statistics: the report has started, ${toCheck.length - index} chats are left for the next refresh`);
        break;
      }
      await this.checkTouch({ touch, now }).catch((error) => this.logger.warn(`Touch outcome of chat ${touch.chatId} not checked: ${(error as Error).message}`));
      await new Promise((resolve) => setTimeout(resolve, DELAY_BETWEEN_CHATS_MS));
    }
    if (!this.sheetWriter.isConfigured()) return this.logger.log('Touch statistics: no Google key configured, the spreadsheet is not written');

    await this.sheetWriter.writeTable({ tab: TOUCH_STATS_TAB, rows: buildTouchStatsRows({ touches, now }) });
    await this.sheetWriter.writeTable({ tab: TOUCH_STATS_WEEK_TAB, rows: buildWeeklyStatsRows({ touches, now }) });
    await this.writeMissingVideos({ touches, now });
    this.logger.log(`Touch statistics updated: ${touches.length} touches, ${toCheck.length} checked in Sitniks`);
  }

  /** Without the folder listing the tab would show articles she has already added, so a failed listing leaves the tab as it was. */
  private async writeMissingVideos(params: { touches: SentTouch[]; now: Date }): Promise<void> {
    try {
      const folderFileNames = (await this.videoLibraryService.listVideos()).map((file) => file.fileName);
      await this.sheetWriter.writeTable({ tab: TOUCH_STATS_MISSING_TAB, rows: buildMissingVideoRows({ touches: params.touches, folderFileNames, now: params.now }) });
    } catch (error) {
      this.logger.warn(`Touch statistics: the tab "${TOUCH_STATS_MISSING_TAB}" was not updated: ${(error as Error).message}`);
    }
  }

  private async checkTouch(params: { touch: SentTouch; now: Date }): Promise<void> {
    const { touch } = params;
    const outcome = findTouchOutcome({ messages: await this.readSince({ chatId: touch.chatId, since: touch.touchedAt }), touchedAt: touch.touchedAt });
    touch.repliedAt = touch.repliedAt ?? outcome.repliedAt;
    touch.orderedAt = outcome.orderedAt;
    touch.outcomeCheckedAt = params.now;
    await this.touchLogService.saveOutcome({ id: touch.id, repliedAt: touch.repliedAt, orderedAt: touch.orderedAt, outcomeCheckedAt: params.now });
  }

  /** Newest-first pages until the touch is reached (internal notes and deleted messages are already left out by the messages service). */
  private async readSince(params: { chatId: string; since: Date }): Promise<ChatMessage[]> {
    const messages: ChatMessage[] = [];
    for (let page = 0; page < MAX_MESSAGE_PAGES; page++) {
      const response = await this.messagesService.listMessages({ chatId: params.chatId, limit: MESSAGES_PAGE_SIZE, skip: page * MESSAGES_PAGE_SIZE });
      messages.push(...response.data);
      const oldest = response.data.at(-1);
      if ((response.fetchedCount ?? response.data.length) < MESSAGES_PAGE_SIZE || !oldest || Date.parse(oldest.createdAt) < params.since.getTime()) break;
    }
    return messages;
  }
}
