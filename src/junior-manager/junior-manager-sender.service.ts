import { Injectable, Logger } from '@nestjs/common';

import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';

import { buildChatUrl } from '../chat-links/chat-link-render';
import { SitniksChatSendService } from '../sitniks-chat-send/sitniks-chat-send.service';
import { SitniksChatUpdateService } from '../sitniks-chat-update/sitniks-chat-update.service';
import { escapeHtml } from '../telegram/telegram-format';
import { TelegramService } from '../telegram/telegram.service';
import { SEND_GAP_MS } from './junior-manager.constants';

/** One outgoing piece: a text or a single attachment (Messenger takes one attachment per message, 2026-12-09). */
export type OutgoingPart = { text: string } | { attachment: string };

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Sends the agent's reply piece by piece, tags handed-over chats and tells the owner. */
@Injectable()
export class JuniorManagerSenderService {
  private readonly logger = new Logger(JuniorManagerSenderService.name);

  constructor(
    private readonly sendService: SitniksChatSendService,
    private readonly updateService: SitniksChatUpdateService,
    private readonly telegramService: TelegramService,
  ) {}

  /** Stops at the first refused piece; an uncertain one is never repeated (a blind resend duplicated a video, 2026-11-19). */
  async sendParts(params: { chatId: string; parts: OutgoingPart[]; /** Asked before each next text: true when she has written again and the rest must wait. */ wroteAgain?: () => Promise<boolean> }): Promise<number> {
    let sent = 0;
    for (const part of params.parts) {
      if (sent > 0) await pause(SEND_GAP_MS);
      if (sent > 0 && 'text' in part && (await params.wroteAgain?.())) return sent;
      const result = await this.sendService.sendMessage('text' in part ? { chatId: params.chatId, text: part.text } : { chatId: params.chatId, attachments: [part.attachment] });
      if (result.outcome === 'rejected') {
        this.logger.warn(`Junior manager: Sitniks refused a message in chat ${params.chatId} (${result.detail}), the rest is not sent`);
        return sent;
      }
      sent += 1;
    }
    return sent;
  }

  /** PUT replaces the whole tag list, so the chat's own tags go along (2026-12-09). */
  async addTag(params: { chat: ChatListItem; tag: string }): Promise<void> {
    if (params.chat.tags.includes(params.tag)) return;
    await this.updateService.updateChat({ chatId: params.chat.id, tags: [...params.chat.tags, params.tag] });
  }

  /** Returns the chat with its new tag list, so later tagging does not bring the removed ones back. */
  async removeTags(params: { chat: ChatListItem; tags: string[] }): Promise<ChatListItem> {
    const tags = params.chat.tags.filter((tag) => !params.tags.includes(tag));
    await this.updateService.updateChat({ chatId: params.chat.id, tags });
    return { ...params.chat, tags };
  }

  async notifyOwner(params: { chat: ChatListItem; title: string; details: string }): Promise<void> {
    const link = `<a href="${buildChatUrl(params.chat.id)}">${escapeHtml(params.chat.userName)}</a>`;
    await this.telegramService.sendOwnerMessage(`🤖<b>Аліна: ${escapeHtml(params.title)}</b>\n${link}\n${escapeHtml(params.details)}`);
  }
}
