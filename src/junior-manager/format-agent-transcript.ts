import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

import { toKyivTime } from '../claude/transcript-formatter';

/**
 * The dialog as Alina reads it. Messages the shop sends through the API carry no manager name, so the shared
 * formatter (which tells the shop by a named message) took Alina's own replies for the client's (2026-12-10).
 * Here the client is told by her id: everything else is the shop.
 */
export function formatAgentTranscript(params: { messagesNewestFirst: ChatMessage[]; clientId: string }): string {
  return [...params.messagesNewestFirst]
    .sort((first, second) => Date.parse(first.createdAt) - Date.parse(second.createdAt))
    .map((message) => {
      const fromClient = !message.managerName && message.sentBy === params.clientId;
      const speaker = fromClient ? 'КЛІЄНТКА' : message.managerName ? `МАГАЗИН (${message.managerName})` : 'МАГАЗИН (ти, Аліна)';
      const media = message.messageType === 'image' ? '[фото] ' : message.messageType === 'video' ? '[відео] ' : '';
      return `[${toKyivTime(message.createdAt)}] ${speaker}: ${media}${(message.text ?? '').trim()}`;
    })
    .join('\n');
}
