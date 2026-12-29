import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

import { GREETING_MARKER } from './junior-manager.constants';

/** Two spaces in «при  отриманні» once hid that she was buying (owner's test, 2026-12-29). */
const plainText = (message: ChatMessage): string => (message.text ?? '').replace(/\s+/g, ' ').trim();

export type ConversationTexts = { client: string; shop: string[]; hasPhoto: boolean };

/** What both sides wrote in this conversation, from her message that caused the greeting: a wish to buy said two messages ago still counts. */
export function readConversationTexts(messagesNewestFirst: ChatMessage[], clientId: string): ConversationTexts {
  const isClient = (message: ChatMessage): boolean => !message.managerName && message.sentBy === clientId;
  const greeting = messagesNewestFirst.findIndex((message) => !isClient(message) && (message.text ?? '').includes(GREETING_MARKER));
  // Her message that caused the greeting is older than the greeting itself: the messages right before it belong here too.
  const before = messagesNewestFirst.findIndex((message, index) => index > greeting && !isClient(message));
  const current = greeting === -1 || before === -1 ? messagesNewestFirst : messagesNewestFirst.slice(0, before);
  const shop = greeting === -1 ? messagesNewestFirst : messagesNewestFirst.slice(0, greeting);
  return {
    client: current.filter(isClient).map(plainText).join(' / '),
    hasPhoto: current.some((message) => isClient(message) && message.messageType === 'image'),
    shop: shop.filter((message) => !isClient(message)).map((message) => message.text ?? ''),
  };
}

/** Everything the given messages say, as one line. */
export const joinTexts = (messages: ChatMessage[]): string => messages.map(plainText).join(' ');
