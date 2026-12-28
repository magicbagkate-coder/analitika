import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

import { GREETING_MARKER, NEEDS_MANAGER_TAG, ORDER_TAG } from './junior-manager.constants';

/** The tags Alina puts when she passes a chat on. */
export const HANDOVER_TAGS = [ORDER_TAG, NEEDS_MANAGER_TAG];

export const isHandedOver = (tags: string[]): boolean => HANDOVER_TAGS.some((tag) => tags.includes(tag));

/**
 * Whether the chat now belongs to a person and Alina keeps out. An order does: the senior manager sends the requisites. A call for a
 * manager alone does not (owner, 2026-12-28: the client sent one more bag and got silence): Alina goes on answering until a manager
 * has really written in this conversation.
 */
export function personTookOver(params: { tags: string[]; messagesNewestFirst: ChatMessage[] }): boolean {
  if (params.tags.includes(ORDER_TAG)) return true;
  if (!params.tags.includes(NEEDS_MANAGER_TAG)) return false;
  const greetingIndex = params.messagesNewestFirst.findIndex((message) => (message.text ?? '').includes(GREETING_MARKER));
  const conversation = greetingIndex === -1 ? params.messagesNewestFirst : params.messagesNewestFirst.slice(0, greetingIndex);
  return conversation.some((message) => Boolean(message.managerName));
}
