import { findAccountSentBy } from '../claude/transcript-formatter';
import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

const LOST_THRESHOLD_MINUTES = 20;

/**
 * Lost = the latest message that is not the bot's (auto-responder or our touch bot, which send no managerName
 * and share the account's own `sentBy`) is from the client and has sat unanswered for at least
 * LOST_THRESHOLD_MINUTES. A touch sent by the bot is no client message (owner, 2026-12-01).
 * `messages` is newest-first (Sitniks API order).
 */
export function isLostChat(params: { messages: ChatMessage[]; nowMs: number }): boolean {
  const accountSentBy = findAccountSentBy(params.messages);
  const latestMessage = params.messages.find((message) => message.managerName || !accountSentBy || message.sentBy !== accountSentBy);
  if (!latestMessage || latestMessage.managerName) return false;

  const minutesSinceLastMessage = (params.nowMs - new Date(latestMessage.createdAt).getTime()) / (60 * 1000);
  return minutesSinceLastMessage >= LOST_THRESHOLD_MINUTES;
}
