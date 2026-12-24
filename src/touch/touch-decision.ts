import { startOfKyivDayUtc } from '../kyiv-time';
import { isInsideMessagingWindow } from './messaging-window';
import { isInsideTouchWindow, type TouchWindow } from './touch-time';
import { MAX_TOUCH_AGE_HOURS } from './touch.constants';
import type { ChatTouchFacts } from './touch-chat-facts';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

export type TouchDecisionInput = {
  facts: ChatTouchFacts;
  /** "regular": the 10-minute check with the hour of waiting. "morning": the 08:00 pass for yesterday's leftovers. */
  pass: 'regular' | 'morning';
  now: Date;
  waitMinutes: number;
  readSeenAt: Date | null;
  /** A touch went out and the client has not written since. */
  hasUnansweredTouch: boolean;
  /** The channel of the chat ('instagram', 'facebook'...), which decides how long the client may still be written to. */
  initialSource: string | undefined;
  touchWindow: TouchWindow;
};

/**
 * touch: send it now. start-waiting: the client has just been seen as having read it, so the hour starts now.
 * wait: not yet (the hour has not passed or the touch window is closed). ignore: this chat gets no touch.
 */
export type TouchDecision = 'touch' | 'start-waiting' | 'wait' | 'ignore';

/** The chat's last message came before today (Kyiv): the evening is over, so neither «read» nor the hour is waited for. */
function isFromPreviousDay(input: TouchDecisionInput): boolean {
  const lastMessageAt = input.facts.lastMessageAt;
  return lastMessageAt !== null && lastMessageAt < startOfKyivDayUtc(input.now);
}

function isEligible(input: TouchDecisionInput): boolean {
  if (input.hasUnansweredTouch) return false;
  if (input.facts.lastParty !== 'manager') return false;
  if (!input.facts.anchorIsRead && !isFromPreviousDay(input)) return false;
  if (!isInsideMessagingWindow({ initialSource: input.initialSource, lastClientAt: input.facts.lastClientAt, now: input.now })) return false;
  const lastMessageAt = input.facts.lastMessageAt;
  return lastMessageAt !== null && input.now.getTime() - lastMessageAt.getTime() <= MAX_TOUCH_AGE_HOURS * HOUR_MS;
}

/**
 * Owner's rules (2026-11-20 / 2026-11-25): touch only after a manager's message that the client has read and
 * not answered, an hour after the bot first saw it read, inside the touch window. In the morning pass the hour and
 * the window do not apply — those chats waited all night. Since 2026-12-24 (owner) a chat of the previous day is touched
 * even when the client has not read the message, and at once if only the 10-minute check reaches it.
 */
export function decideTouch(input: TouchDecisionInput): TouchDecision {
  if (!isEligible(input)) return 'ignore';
  if (input.pass === 'morning') return 'touch';
  const isInsideWindow = isInsideTouchWindow({ now: input.now, window: input.touchWindow });
  if (isFromPreviousDay(input)) return isInsideWindow ? 'touch' : 'wait';
  if (input.readSeenAt === null) return 'start-waiting';
  if (!isInsideWindow) return 'wait';
  return input.now.getTime() - input.readSeenAt.getTime() >= input.waitMinutes * MINUTE_MS ? 'touch' : 'wait';
}
