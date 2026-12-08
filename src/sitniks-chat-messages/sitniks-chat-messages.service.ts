import { Injectable } from '@nestjs/common';
import { SitniksClientService } from '../sitniks-client/sitniks-client.service';
import type { ChatMessage, ListChatMessagesParams, ListChatMessagesResponse } from './sitniks-chat-messages.types';

const INTERNAL_NOTE_SCOPE = 'internal_note';

/**
 * Wraps GET /open-api/chats/{chatId}/messages — reading one chat's messages, nothing else.
 * Staff-only internal notes and deleted messages are dropped here, at the single entry point: the client
 * does not see them, so they must not count as manager replies, unanswered questions, evaluated content
 * or "new messages" for re-evaluation.
 */
@Injectable()
export class SitniksChatMessagesService {
  constructor(private readonly sitniksClient: SitniksClientService) {}

  async listMessages(params: ListChatMessagesParams): Promise<ListChatMessagesResponse> {
    const { chatId, ...query } = params;
    const response = await this.sitniksClient.get<ListChatMessagesResponse>(`/open-api/chats/${chatId}/messages`, query);
    const visible = response.data.filter((message) => message.messageScope !== INTERNAL_NOTE_SCOPE && !message.isDeleted);
    return { ...response, data: visible, fetchedCount: response.data.length };
  }

  /**
   * The staff-only notes of a chat, newest first: the other half of the same endpoint. Managers leave the
   * article of a touch video here (owner, 2026-11-25), so this is the one place that reads them on purpose.
   */
  async listInternalNotes(params: { chatId: string; limit?: number }): Promise<ChatMessage[]> {
    const response = await this.sitniksClient.get<ListChatMessagesResponse>(`/open-api/chats/${params.chatId}/messages`, { limit: params.limit });
    return response.data.filter((message) => message.messageScope === INTERNAL_NOTE_SCOPE);
  }
}
