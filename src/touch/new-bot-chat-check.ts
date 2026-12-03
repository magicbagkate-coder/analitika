import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

const HOUR_MS = 60 * 60 * 1000;
/** Meta's 24-hour messaging window, with a margin so a send never lands on its very edge. */
const CLIENT_FRESH_HOURS = 21;
/** The client gets an hour with the price before the reminder (the same hour as in "Вибір товару"). */
const MIN_PRICE_AGE_HOURS = 1;
const PRICE_WORD = /вартість/i;

export type NewBotSkipReason = 'no-price' | 'manager-in-chat' | 'client-wrote' | 'window-closed' | 'price-too-fresh';

export type NewBotChatCheck = { due: true; priceMessage: ChatMessage } | { due: false; reason: NewBotSkipReason };

/**
 * Whether a chat of the new-bot status is due for its text touch (rules of the hand-made runs, 2026-12-02/03): the
 * shop's automatic reply with the price is there, no manager has joined, the client has not written since the price,
 * the price is at least an hour old, and the client wrote within the messaging window. `clientId` is the chat's
 * userId: every other unnamed sender is the shop's own bot.
 */
export function checkNewBotChat(params: { messagesNewestFirst: ChatMessage[]; clientId: string; now: Date }): NewBotChatCheck {
  const { messagesNewestFirst, clientId, now } = params;
  const isClient = (message: ChatMessage): boolean => !message.managerName && message.sentBy === clientId;
  const priceMessage = messagesNewestFirst.find((message) => !message.managerName && !isClient(message) && PRICE_WORD.test(message.text ?? ''));
  if (!priceMessage) return { due: false, reason: 'no-price' };
  if (messagesNewestFirst.some((message) => message.managerName)) return { due: false, reason: 'manager-in-chat' };

  const priceAt = Date.parse(priceMessage.createdAt);
  const clientTimes = messagesNewestFirst.filter(isClient).map((message) => Date.parse(message.createdAt));
  if (clientTimes.some((time) => time > priceAt)) return { due: false, reason: 'client-wrote' };
  const lastClientAt = Math.max(0, ...clientTimes);
  if (now.getTime() - lastClientAt > CLIENT_FRESH_HOURS * HOUR_MS) return { due: false, reason: 'window-closed' };
  if (now.getTime() - priceAt < MIN_PRICE_AGE_HOURS * HOUR_MS) return { due: false, reason: 'price-too-fresh' };
  return { due: true, priceMessage };
}
