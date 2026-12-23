import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { SitniksChatMessagesService } from '../sitniks-chat-messages/sitniks-chat-messages.service';
import { TelegramService } from '../telegram/telegram.service';
import { TouchLogService } from '../touch-log/touch-log.service';
import { HUMAN_TOUCHER_NAMES, MESSAGES_TO_READ, NEW_BOT_STATUS, TEST_STATUS } from './touch.constants';
import { readChatTouchFacts, type ChatTouchFacts } from './touch-chat-facts';
import { decideTouch, type TouchDecision } from './touch-decision';
import { whenToLookAgain } from './touch-recheck';
import { isInsideTouchWindow } from './touch-time';
import { formatDryRunTouch, type MissingVideoChat, type SkippedChat } from './touch-messages';
import { TouchApprovalService } from './touch-approval.service';
import { TouchPlannerService, type TouchPlanResult } from './touch-planner.service';
import { TouchSenderService } from './touch-sender.service';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';
import type { TouchAttemptEntity } from '../touch-log/touch-attempt.entity';

export type TouchPass = 'regular' | 'morning';

export type ProcessChatParams = {
  chat: ChatListItem;
  pass: TouchPass;
  /** The owner chose "touch anyway" for a chat the dialog had ruled out. */
  force?: boolean;
  /** The owner chose "touch without video" for a chat that lacked an article or a video. */
  textOnly?: boolean;
};

export type ProcessChatResult = {
  /** A touch went out earlier and the client has not written since — the morning pass closes such a chat. */
  hasUnansweredTouch: boolean;
  /** A touch was sent, asked for approval or (in a dry run) would have been made. */
  touched: boolean;
  /** The touch has really gone out to the client on this look. */
  sent?: boolean;
  noArticle: boolean;
  /** Articles written in the chat that have no video in the folder. */
  noVideo: MissingVideoChat[];
  /** A touch the dialog itself ruled out — set only while the owner still checks such decisions. */
  skipped: SkippedChat | null;
  /** Nothing but a change of the chat (a new message or tag) can make it due: the 10-minute check need not read it again (2026-12-19). */
  settled?: boolean;
  /** With `settled`: the moment only time could make the chat due (the hour of waiting ends). */
  recheckAt?: number | null;
};

const NO_ARTICLE_KEY = 'no-article:';
const NOTHING_HAPPENED: Omit<ProcessChatResult, 'hasUnansweredTouch'> = { touched: false, noArticle: false, noVideo: [], skipped: null };

/**
 * One chat, one look: reads its messages, decides whether a touch is due (see decideTouch) and, if so, plans
 * it and either asks the owner, sends it, or — in a dry run — only describes it to her.
 */
@Injectable()
export class TouchChatService {
  private readonly describedInDryRun = new Set<string>();

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly sitniksChatMessagesService: SitniksChatMessagesService,
    private readonly touchLogService: TouchLogService,
    private readonly touchPlannerService: TouchPlannerService,
    private readonly touchApprovalService: TouchApprovalService,
    private readonly touchSenderService: TouchSenderService,
    private readonly telegramService: TelegramService,
  ) {}

  async processChat(params: ProcessChatParams): Promise<ProcessChatResult> {
    const response = await this.sitniksChatMessagesService.listMessages({ chatId: params.chat.id, limit: MESSAGES_TO_READ });
    const facts = readChatTouchFacts(response.data, { clientId: params.chat.userId === undefined ? undefined : String(params.chat.userId), botSpeaksForShop: params.chat.status === NEW_BOT_STATUS });
    const hasUnansweredTouch = await this.hasUnansweredTouch({ chatId: params.chat.id, facts });
    await this.retireOutdatedAttempts({ chatId: params.chat.id, currentAnchor: facts.anchorMessageId });
    if (facts.anchorMessageId === null) return { hasUnansweredTouch, settled: true, ...NOTHING_HAPPENED };
    const anchor = response.data.find((message) => message.id === facts.anchorMessageId);
    // A toucher's message is a touch already (owner, 2026-12-02): the bot must not add a second one after it.
    if (anchor?.managerName && HUMAN_TOUCHER_NAMES.includes(anchor.managerName)) return { hasUnansweredTouch, settled: true, ...NOTHING_HAPPENED };

    const attempt = await this.touchLogService.findForAnchor({ chatId: params.chat.id, anchorMessageId: facts.anchorMessageId });
    const unanswered = hasUnansweredTouch && params.chat.status !== TEST_STATUS;
    const decision = decideTouch({
      facts,
      pass: params.pass,
      now: new Date(),
      waitMinutes: this.appConfig.getTouchWaitMinutes(),
      readSeenAt: attempt?.readSeenAt ?? null,
      // The "client has not answered the last touch" rule is for real chats only; in the test status the staff
      // set the chats up again on purpose (owner, 2026-11-26). The morning pass still gets the real answer below.
      hasUnansweredTouch: unanswered,
      initialSource: params.chat.initialSource,
      touchWindow: this.appConfig.getTouchWindow(),
    });
    const outcome = await this.act({ decision, chat: params.chat, anchorMessageId: facts.anchorMessageId, attempt, messages: response.data, force: params.force === true, textOnly: params.textOnly === true });
    const now = new Date();
    const recheck = whenToLookAgain({ decision, unanswered, anchorIsRead: facts.anchorIsRead, anchorAt: facts.lastParty === 'manager' ? facts.lastMessageAt : null, touched: outcome.touched, readSeenAt: attempt?.readSeenAt ?? null, waitMinutes: this.appConfig.getTouchWaitMinutes(), insideTouchWindow: isInsideTouchWindow({ now, window: this.appConfig.getTouchWindow() }), now });
    return { hasUnansweredTouch, ...recheck, ...outcome };
  }

  private async act(params: ActParams): Promise<Omit<ProcessChatResult, 'hasUnansweredTouch'>> {
    if (params.decision === 'start-waiting') {
      await this.startWaiting(params);
      return NOTHING_HAPPENED;
    }
    if (params.decision !== 'touch') return NOTHING_HAPPENED;
    return this.touchChat(params);
  }

  /** The hour starts when the bot first sees "read": Sitniks gives no read time of its own. */
  private async startWaiting(params: ActParams): Promise<void> {
    if (params.attempt) return this.touchLogService.markReadSeen({ id: params.attempt.id, readSeenAt: new Date() });
    await this.createAttempt({ ...params, readSeenAt: new Date() });
  }

  private async touchChat(params: ActParams): Promise<Omit<ProcessChatResult, 'hasUnansweredTouch'>> {
    const attempt = params.attempt ?? (await this.createAttempt({ ...params, readSeenAt: null }));
    if (params.force && attempt.state === 'skipped') await this.touchLogService.claimState({ id: attempt.id, from: ['skipped'], to: 'watching' });
    else if (attempt.state !== 'watching') return NOTHING_HAPPENED;

    const clientName = attempt.clientName;
    const planned = await this.touchPlannerService.planTouch({ chatId: attempt.chatId, clientName, messagesNewestFirst: params.messages, forceTouch: params.force, textOnly: params.textOnly });
    if (planned.status === 'skip') return this.skipByMeaning({ attempt, reason: planned.skipReason ?? '' });
    if (planned.status !== 'ready' || !planned.plan) return this.reportMissing({ attempt, planned });

    await this.touchLogService.savePlan({ id: attempt.id, plan: planned.plan });
    const saved = (await this.touchLogService.findById(attempt.id)) ?? attempt;
    const sent = await this.deliver(saved);
    // Videos that exist go out; the articles without one are still named to the owner, once.
    const left = await this.reportMissing({ attempt, planned });
    return { ...left, touched: true, sent };
  }

  /** Dry run only describes; live asks the owner for the first 30 real touches, then sends by itself. True when the touch went out. */
  private async deliver(attempt: TouchAttemptEntity): Promise<boolean> {
    if (this.appConfig.getTouchMode() === 'dry-run') {
      await this.describeDryRun(attempt);
      return false;
    }
    if (this.needsApproval(attempt)) {
      await this.touchApprovalService.requestApproval(attempt);
      return false;
    }

    const won = await this.touchLogService.claimState({ id: attempt.id, from: ['watching'], to: 'sending' });
    if (!won) return false;
    return this.touchSenderService.sendTouch({ attempt, announce: attempt.sourceStatus === TEST_STATUS });
  }

  /** Touches in real statuses are approved by hand until the owner says «начали»; the test status sends by itself (owner, 2026-11-26/27). */
  private needsApproval(attempt: TouchAttemptEntity): boolean {
    return attempt.sourceStatus !== TEST_STATUS && this.appConfig.getTouchApprovalRequired();
  }

  private async describeDryRun(attempt: TouchAttemptEntity): Promise<void> {
    const key = `${attempt.chatId}:${attempt.anchorMessageId}`;
    if (this.describedInDryRun.has(key)) return;
    this.describedInDryRun.add(key);
    await this.telegramService.sendOwnerMessage(
      formatDryRunTouch({
        chatId: attempt.chatId,
        clientName: attempt.clientName,
        plan: { article: attempt.article ?? '', videos: attempt.videos ?? [], missingVideos: attempt.missingVideos ?? [], messageText: attempt.messageText ?? '' },
      }),
    );
  }

  /** A chat is named to the owner once per anchor and per list of missing articles — a changed note is named again; the caller sends all names together. */
  private async reportMissing(params: { attempt: TouchAttemptEntity; planned: TouchPlanResult }): Promise<Omit<ProcessChatResult, 'hasUnansweredTouch'>> {
    const { attempt, planned } = params;
    const nothingToSay = planned.status === 'ready' && planned.missing.length === 0;
    // Most new-bot chats never get an article: naming each of them would bury the owner (2026-11-27).
    if (planned.status === 'no-article' && attempt.sourceStatus === NEW_BOT_STATUS) return NOTHING_HAPPENED;
    const key = `${planned.status}:${[...planned.missing].sort().join(',')}`;
    if (nothingToSay || this.wasAlerted({ attempt, key })) return NOTHING_HAPPENED;
    await this.touchLogService.markMissingAlerted({ id: attempt.id, key });

    const chat = { chatId: attempt.chatId, clientName: attempt.clientName };
    return { touched: false, noArticle: planned.status === 'no-article', noVideo: planned.missing.map((article) => ({ ...chat, article })), skipped: null };
  }

  /** Alerts sent before the key existed only ever named "no article", so that is all a row without a key counts as. */
  private wasAlerted(params: { attempt: TouchAttemptEntity; key: string }): boolean {
    const { attempt, key } = params;
    if (attempt.missingAlertedKey) return attempt.missingAlertedKey === key;
    return attempt.missingAlertedAt !== null && key === NO_ARTICLE_KEY;
  }

  /** The dialog says no touch: the reason is kept, and shown to the owner while she still checks these decisions. */
  private async skipByMeaning(params: { attempt: TouchAttemptEntity; reason: string }): Promise<Omit<ProcessChatResult, 'hasUnansweredTouch'>> {
    await this.touchLogService.markSkippedByMeaning({ id: params.attempt.id, reason: params.reason });
    const skipped = this.isOwnerChecking(params.attempt) ? { chatId: params.attempt.chatId, clientName: params.attempt.clientName, reason: params.reason, attemptId: params.attempt.id } : null;
    return { ...NOTHING_HAPPENED, skipped };
  }

  /** While the owner approves touches by hand, and always in the test status, she also sees the clients that were skipped. */
  private isOwnerChecking(attempt: TouchAttemptEntity): boolean {
    return attempt.sourceStatus === TEST_STATUS || this.appConfig.getTouchApprovalRequired();
  }

  private async createAttempt(params: ActParams & { readSeenAt: Date | null }): Promise<TouchAttemptEntity> {
    return this.touchLogService.createWatching({
      chatId: params.chat.id,
      anchorMessageId: params.anchorMessageId,
      clientName: params.chat.userNickName ?? params.chat.userName,
      sourceStatus: params.chat.status,
      readSeenAt: params.readSeenAt,
    });
  }

  private async hasUnansweredTouch(params: { chatId: string; facts: ChatTouchFacts }): Promise<boolean> {
    const latest = await this.touchLogService.findLatestMadeTouch(params.chatId);
    if (!latest?.touchedAt) return false;
    return params.facts.lastClientAt === null || params.facts.lastClientAt.getTime() < latest.touchedAt.getTime();
  }

  /** A touch that waited for an hour or for the owner is void once the chat has moved on. */
  private async retireOutdatedAttempts(params: { chatId: string; currentAnchor: string | null }): Promise<void> {
    const open = await this.touchLogService.findOpenForChat(params.chatId);
    for (const attempt of open.filter((item) => item.anchorMessageId !== params.currentAnchor)) {
      await this.touchLogService.setState({ id: attempt.id, state: 'stale' });
    }
  }
}

type ActParams = {
  decision: TouchDecision;
  chat: ChatListItem;
  anchorMessageId: string;
  attempt: TouchAttemptEntity | null;
  messages: Parameters<TouchPlannerService['planTouch']>[0]['messagesNewestFirst'];
  force: boolean;
  textOnly: boolean;
};
