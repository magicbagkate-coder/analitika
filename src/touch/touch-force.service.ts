import { Injectable, Logger } from '@nestjs/common';
import { getKyivHourMinute } from '../kyiv-time';
import { SitniksChatService } from '../sitniks-chat/sitniks-chat.service';
import { TelegramOwnerBotService } from '../telegram/telegram-owner-bot.service';
import { TelegramService } from '../telegram/telegram.service';
import { escapeHtml } from '../telegram/telegram-format';
import { TouchLogService } from '../touch-log/touch-log.service';
import { TouchVideoLibraryService } from '../touch-video-library/touch-video-library.service';
import { RETRY_PREFIX, TEXT_ONLY_PREFIX } from './touch-approval.service';
import { TouchChatService, type ProcessChatResult } from './touch-chat.service';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';

/** A touch younger than this is the one the owner's button was about. */
const RECENT_TOUCH_MS = 24 * 60 * 60 * 1000;

type PrepareParams ={ chatId: string; clientName?: string; force: boolean; textOnly?: boolean };

/**
 * The owner's buttons under the "what the bot could not do" message: "touch anyway" under a skipped client
 * (2026-11-26) and "added the article / the video" under a client that lacked one (2026-12-01). Both prepare the
 * touch at once and send the usual "Send / Skip" request. The button answers at once; the preparation (the video
 * may need compressing) runs in the background and the result — the request, or why there is none — comes as a
 * message.
 */
@Injectable()
export class TouchForceService {
  private readonly logger = new Logger(TouchForceService.name);

  constructor(
    private readonly touchLogService: TouchLogService,
    private readonly sitniksChatService: SitniksChatService,
    private readonly touchChatService: TouchChatService,
    private readonly telegramService: TelegramService,
    private readonly telegramOwnerBotService: TelegramOwnerBotService,
    private readonly touchVideoLibraryService: TouchVideoLibraryService,
  ) {}

  /** The short answer shown on the pressed button. */
  async forceTouch(attemptId: string): Promise<string> {
    const attempt = await this.touchLogService.findById(attemptId);
    if (!attempt) return 'Не найдено';
    if (attempt.state !== 'skipped') return 'Уже обработано';

    this.prepareInBackground({ chatId: attempt.chatId, clientName: attempt.clientName, force: true });
    return 'Готовлю касание…';
  }

  /** "Added the article / the video": the bot looks at the chat again by its usual rules and names what is still missing. */
  async retryTouch(chatId: string): Promise<string> {
    await this.touchLogService.clearMissingAlerted(chatId);
    // Pressed right after an upload, the 10-minute folder list did not have the new video yet (2026-12-03).
    this.touchVideoLibraryService.forgetList();
    this.prepareInBackground({ chatId, force: false });
    return 'Проверяю чат…';
  }

  /** "Touch without video" (owner, 2026-12-01): no video exists, so the bot prepares a general reminder text and asks her to approve it. */
  async textOnlyTouch(chatId: string): Promise<string> {
    this.prepareInBackground({ chatId, force: false, textOnly: true });
    return 'Готовлю касание без видео…';
  }

  private prepareInBackground(params: PrepareParams): void {
    void this.prepare(params).catch((error) => this.logger.error(`Touch preparation failed: ${(error as Error).message}`));
  }

  private async prepare(params: PrepareParams): Promise<void> {
    let clientName = params.clientName ?? params.chatId;
    try {
      const details = await this.sitniksChatService.getChat(params.chatId);
      clientName = params.clientName ?? details.userNickName ?? details.userName ?? params.chatId;
      const chat: ChatListItem = {
        id: details.id,
        status: details.status,
        tags: details.tags,
        lastMessageCreatedAt: details.lastMessageCreatedAt ?? '',
        userName: details.userName ?? clientName,
        userNickName: details.userNickName,
        initialSource: details.initialSource,
      };
      const result = await this.touchChatService.processChat({ chat, pass: 'morning', force: params.force, textOnly: params.textOnly });
      if (!result.touched) await this.tellFailure({ chatId: params.chatId, clientName, result });
    } catch (error) {
      await this.tell(`⚠️ Не вышло подготовить касание для ${escapeHtml(clientName)}: ${escapeHtml((error as Error).message)}`);
    }
  }

  private explain(result: ProcessChatResult): string {
    if (result.noArticle) return 'в чате нет заметки с артикулом.';
    if (result.noVideo.length > 0) return `для артикула ${escapeHtml(result.noVideo.map((chat) => chat.article).join(', '))} нет видео в папке.`;
    return 'чат изменился (клиентка ответила или не прочитала сообщение менеджера).';
  }

  /** The bot may have touched the client by itself before the button was pressed: that is said plainly, not "the chat changed" (2026-12-03). */
  private async findRecentTouch(chatId: string): Promise<string | null> {
    const latest = await this.touchLogService.findLatestMadeTouch(chatId);
    if (!latest?.touchedAt || Date.now() - latest.touchedAt.getTime() > RECENT_TOUCH_MS) return null;
    const { hour, minute } = getKyivHourMinute(latest.touchedAt);
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }

  /** A missing article or video gets its button again: the one under the first message is gone once pressed. */
  private async tellFailure(params: { chatId: string; clientName: string; result: ProcessChatResult }): Promise<void> {
    const { chatId, clientName, result } = params;
    const touchedAt = await this.findRecentTouch(chatId);
    if (touchedAt) return this.tell(`✅ ${escapeHtml(clientName)}: касание уже отправлено в ${touchedAt}, повторно не нужно.`);
    const text = `⚠️ Не вышло подготовить касание для ${escapeHtml(clientName)}: ${this.explain(result)}`;
    if (!result.noArticle && result.noVideo.length === 0) return this.tell(text);
    const label = result.noArticle ? 'Добавила артикул' : 'Добавила видео';
    const rows = [
      [{ label: `${label}: ${clientName}`.slice(0, 40), data: `${RETRY_PREFIX}${chatId}` }],
      [{ label: `Касание без видео: ${clientName}`.slice(0, 40), data: `${TEXT_ONLY_PREFIX}${chatId}` }],
    ];
    await this.telegramOwnerBotService.sendWithButtons({ text, rows });
  }

  private async tell(text: string): Promise<void> {
    await this.telegramService.sendOwnerMessage(text);
  }
}
