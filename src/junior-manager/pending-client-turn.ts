import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

import { ANSWER_WINDOW_MS, CLIENT_QUIET_MS, GREETING_MARKER } from './junior-manager.constants';

export type PendingTurn = { due: true; clientMessages: ChatMessage[]; greeted: boolean } | { due: false; reason: 'shop-spoke-last' | 'client-typing' | 'window-closed' | 'empty' };

/**
 * Whether the client is waiting for an answer: her message is the newest one, she has been quiet for a moment (she
 * often writes in two or three bits), and the Meta window is still open. Returns every message she wrote since the
 * shop's last one, so no question of hers is skipped (owner, 2026-12-09: «ты проигнорировал вопрос»).
 */
export function findPendingTurn(params: { messagesNewestFirst: ChatMessage[]; clientId: string; now: Date; greetingFreshMs: number }): PendingTurn {
  const { messagesNewestFirst, clientId, now } = params;
  const isClient = (message: ChatMessage): boolean => !message.managerName && message.sentBy === clientId;
  const newest = messagesNewestFirst[0];
  if (!newest) return { due: false, reason: 'empty' };
  if (!isClient(newest)) return { due: false, reason: 'shop-spoke-last' };

  const age = now.getTime() - Date.parse(newest.createdAt);
  if (age < CLIENT_QUIET_MS) return { due: false, reason: 'client-typing' };
  if (age > ANSWER_WINDOW_MS) return { due: false, reason: 'window-closed' };

  const firstShopIndex = messagesNewestFirst.findIndex((message) => !isClient(message));
  const sinceShop = firstShopIndex === -1 ? messagesNewestFirst : messagesNewestFirst.slice(0, firstShopIndex);
  const greeted = messagesNewestFirst.some((message) => !isClient(message) && (message.text ?? '').includes(GREETING_MARKER) && now.getTime() - Date.parse(message.createdAt) < params.greetingFreshMs);
  return { due: true, clientMessages: [...sinceShop].reverse(), greeted };
}
