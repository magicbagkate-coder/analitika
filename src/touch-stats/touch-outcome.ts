import { BOT_BUTTON_TEXTS } from '../claude/client-wait-facts';
import { findAccountSentBy } from '../claude/transcript-formatter';
import { ATTRIBUTION_DAYS, DAY_MS, REQUISITES_PATTERN, TOUCH_ECHO_MS } from './touch-stats.constants';
import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

export type TouchOutcome = { repliedAt: Date | null; orderedAt: Date | null };

type OutcomeCheckState = { touchedAt: Date; orderedAt: Date | null; outcomeCheckedAt: Date | null };

/** A touch is looked at again until it has an order or has been checked once after its window closed. */
export function needsOutcomeCheck(touch: OutcomeCheckState): boolean {
  if (touch.orderedAt) return false;
  if (!touch.outcomeCheckedAt) return true;
  return touch.outcomeCheckedAt.getTime() < touch.touchedAt.getTime() + ATTRIBUTION_DAYS * DAY_MS;
}

/** The touch's own messages carry the shop account's `sentBy` even when no manager wrote in the fetched messages. */
function findTouchSentBy(params: { messages: ChatMessage[]; touchedAt: Date }): string | undefined {
  const touchMs = params.touchedAt.getTime();
  return params.messages.find((message) => !message.managerName && Math.abs(Date.parse(message.createdAt) - touchMs) <= TOUCH_ECHO_MS)?.sentBy;
}

function isClientMessage(params: { message: ChatMessage; accountSentBy: string | undefined }): boolean {
  return !params.message.managerName && params.message.sentBy !== params.accountSentBy;
}

/** A picture or a file (not a text) from the client after the manager's payment details — the receipt (owner, 2026-12-03). */
function findPaymentReceipt(params: { inWindow: ChatMessage[]; accountSentBy: string | undefined }): ChatMessage | undefined {
  const requisites = params.inWindow.find((message) => message.managerName && REQUISITES_PATTERN.test(message.text));
  if (!requisites) return undefined;
  const requisitesMs = Date.parse(requisites.createdAt);
  return params.inWindow.find(
    (message) => Date.parse(message.createdAt) > requisitesMs && isClientMessage({ message, accountSentBy: params.accountSentBy }) && !!message.messageType && message.messageType !== 'text',
  );
}

/**
 * The client's first answer and her payment receipt after a touch, both within ATTRIBUTION_DAYS. A tap on the bot's
 * price button is no answer to us; the bot's and the managers' own messages are never the client's. An order counts
 * once the client sent a receipt after the manager's payment details (owner, 2026-12-03; before that it was the waybill).
 */
export function findTouchOutcome(params: { messages: ChatMessage[]; touchedAt: Date }): TouchOutcome {
  const windowStart = params.touchedAt.getTime() + TOUCH_ECHO_MS;
  const windowEnd = params.touchedAt.getTime() + ATTRIBUTION_DAYS * DAY_MS;
  const accountSentBy = findAccountSentBy(params.messages) ?? findTouchSentBy(params);
  const inWindow = params.messages
    .filter((message) => Date.parse(message.createdAt) > windowStart && Date.parse(message.createdAt) <= windowEnd)
    .sort((first, second) => Date.parse(first.createdAt) - Date.parse(second.createdAt));

  const reply = inWindow.find((message) => isClientMessage({ message, accountSentBy }) && !BOT_BUTTON_TEXTS.has(message.text.trim().toLowerCase()));
  const order = findPaymentReceipt({ inWindow, accountSentBy });
  return { repliedAt: reply ? new Date(reply.createdAt) : null, orderedAt: order ? new Date(order.createdAt) : null };
}
