import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { SitniksChatListService } from '../sitniks-chat-list/sitniks-chat-list.service';
import { SitniksChatMessagesService } from '../sitniks-chat-messages/sitniks-chat-messages.service';
import { TelegramService } from '../telegram/telegram.service';
import { TouchLogService } from '../touch-log/touch-log.service';
import { listChatsInStatus } from './list-chats-in-status';
import { checkNewBotChat } from './new-bot-chat-check';
import { writeNewBotTouchText } from './new-bot-touch-text';
import { DELAY_BETWEEN_REQUESTS_MS, DOUBLE_TOUCH_WINDOW_HOURS, MAX_TOUCH_AGE_HOURS, NEW_BOT_MESSAGES_TO_READ, NEW_BOT_STATUS } from './touch.constants';
import { formatDryRunTouch, formatNewBotSent } from './touch-messages';
import { TouchApprovalService } from './touch-approval.service';
import { TouchSenderService } from './touch-sender.service';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';
import type { TouchAttemptEntity } from '../touch-log/touch-attempt.entity';

const HOUR_MS = 60 * 60 * 1000;

type SentChat = { chatId: string; clientName: string };

/**
 * The text touch of the new-bot status (owner, 2026-12-03), every 20 minutes: the client asked the price through the
 * shop's bot and went quiet. No article and no video there, so no Claude either — the owner's own wording with the
 * item and material from the bot's price message (see writeNewBotTouchText). Sent, sent for approval or, in a dry
 * run, only described — the same switches as the other touches.
 */
@Injectable()
export class TouchNewBotService {
  private readonly logger = new Logger(TouchNewBotService.name);

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly sitniksChatListService: SitniksChatListService,
    private readonly sitniksChatMessagesService: SitniksChatMessagesService,
    private readonly touchLogService: TouchLogService,
    private readonly touchApprovalService: TouchApprovalService,
    private readonly touchSenderService: TouchSenderService,
    private readonly telegramService: TelegramService,
  ) {}

  /** `shouldStop` turns true when the twice-daily report starts: the rest wait for the next pass. */
  async runPass(params: { shouldStop: () => boolean }): Promise<void> {
    const chats = await listChatsInStatus({ chatListService: this.sitniksChatListService, status: NEW_BOT_STATUS, lastMessageAfter: new Date(Date.now() - MAX_TOUCH_AGE_HOURS * HOUR_MS) });
    const sent: SentChat[] = [];
    for (const chat of chats) {
      if (params.shouldStop()) break;
      const touched = await this.touchChat(chat).catch((error) => this.logger.warn(`New-bot touch failed for chat ${chat.id}: ${(error as Error).message}`));
      if (touched) sent.push({ chatId: chat.id, clientName: touched.clientName });
      await new Promise((resolve) => setTimeout(resolve, DELAY_BETWEEN_REQUESTS_MS));
    }
    this.logger.log(`New-bot touch pass done: ${chats.length} chats, ${sent.length} touched`);
    if (sent.length > 0) await this.telegramService.sendOwnerMessage(formatNewBotSent(sent));
  }

  /** The attempt that went out, or null when the chat is not due. */
  private async touchChat(chat: ChatListItem): Promise<TouchAttemptEntity | null> {
    // Without the client's id the client's own "яка вартість?" could pass for the bot's price.
    if (chat.userId === undefined) return null;
    const response = await this.sitniksChatMessagesService.listMessages({ chatId: chat.id, limit: NEW_BOT_MESSAGES_TO_READ });
    const check = checkNewBotChat({ messagesNewestFirst: response.data, clientId: String(chat.userId), now: new Date() });
    if (!check.due) return null;
    const messageText = writeNewBotTouchText({ priceText: check.priceMessage.text, now: new Date() });
    const clientName = chat.userNickName ?? chat.userName;
    if (messageText === null || (await this.wasTouched({ chatId: chat.id, clientName }))) return null;
    if (await this.touchLogService.findForAnchor({ chatId: chat.id, anchorMessageId: check.priceMessage.id })) return null;

    const created = await this.touchLogService.createWatching({ chatId: chat.id, anchorMessageId: check.priceMessage.id, clientName, sourceStatus: NEW_BOT_STATUS, readSeenAt: null });
    await this.touchLogService.savePlan({ id: created.id, plan: { article: '', videos: [], messageText } });
    const attempt = (await this.touchLogService.findById(created.id)) ?? created;
    return this.deliver(attempt);
  }

  /** A new-bot chat gets one touch ever, and the client none if another of her chats got one within the day. */
  private async wasTouched(params: { chatId: string; clientName: string }): Promise<boolean> {
    if (await this.touchLogService.findLatestMadeTouch(params.chatId)) return true;
    return this.touchLogService.hasClientTouchSince({ clientName: params.clientName, since: new Date(Date.now() - DOUBLE_TOUCH_WINDOW_HOURS * HOUR_MS) });
  }

  private async deliver(attempt: TouchAttemptEntity): Promise<TouchAttemptEntity | null> {
    const plan = { article: '', videos: [], messageText: attempt.messageText ?? '' };
    if (this.appConfig.getTouchMode() === 'dry-run') {
      await this.telegramService.sendOwnerMessage(formatDryRunTouch({ chatId: attempt.chatId, clientName: attempt.clientName, plan }));
      return null;
    }
    if (this.appConfig.getTouchApprovalRequired()) {
      await this.touchApprovalService.requestApproval(attempt);
      return null;
    }
    if (!(await this.touchLogService.claimState({ id: attempt.id, from: ['watching'], to: 'sending' }))) return null;
    await this.touchSenderService.sendTouch({ attempt, announce: false });
    const after = await this.touchLogService.findById(attempt.id);
    return after?.state === 'sent' ? after : null;
  }
}
