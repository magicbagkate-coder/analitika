import { Injectable, Logger } from '@nestjs/common';
import { SitniksChatService } from '../sitniks-chat/sitniks-chat.service';
import { TelegramService } from '../telegram/telegram.service';
import { escapeHtml } from '../telegram/telegram-format';
import { TouchLogService } from '../touch-log/touch-log.service';
import { TouchChatService, type ProcessChatResult } from './touch-chat.service';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';

type PrepareParams = { chatId: string; clientName?: string; force: boolean };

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
    this.prepareInBackground({ chatId, force: false });
    return 'Проверяю чат…';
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
      const result = await this.touchChatService.processChat({ chat, pass: 'morning', force: params.force });
      if (!result.touched) await this.tell(`⚠️ Не вышло подготовить касание для ${escapeHtml(clientName)}: ${this.explain(result)}`);
    } catch (error) {
      await this.tell(`⚠️ Не вышло подготовить касание для ${escapeHtml(clientName)}: ${escapeHtml((error as Error).message)}`);
    }
  }

  private explain(result: ProcessChatResult): string {
    if (result.noArticle) return 'в чате нет заметки с артикулом.';
    if (result.noVideo.length > 0) return `для артикула ${escapeHtml(result.noVideo.map((chat) => chat.article).join(', '))} нет видео в папке.`;
    return 'чат изменился (клиентка ответила или не прочитала сообщение менеджера).';
  }

  private async tell(text: string): Promise<void> {
    await this.telegramService.sendOwnerMessage(text);
  }
}
