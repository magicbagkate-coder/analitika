import type { TouchDecision } from './touch-decision';

const MINUTE_MS = 60 * 1000;

export type TouchRecheckInput = {
  decision: TouchDecision;
  /** The «client has not answered the last touch» rule applied to this chat. */
  unanswered: boolean;
  anchorIsRead: boolean;
  /** A touch went out (or was asked for) on this look. */
  touched: boolean;
  /** When the bot first saw the anchor read; for 'start-waiting' that is this look. */
  readSeenAt: Date | null;
  waitMinutes: number;
  insideTouchWindow: boolean;
  now: Date;
};

/** settled: not read again until the chat changes, or until recheckAt when only time can make it due. */
export type TouchRecheck = { settled: boolean; recheckAt: number | null };

const READ_AGAIN: TouchRecheck = { settled: false, recheckAt: null };

/**
 * When the 10-minute check needs to read a chat again (2026-12-19, Sitniks rate limit). Only the client's reading
 * changes nothing in the chat list, so an unread message is read every time; a running hour is read when it ends; a
 * touch decided on and not sent (ruled out by the dialog, no article, waiting for the owner) waits for a change.
 */
export function whenToLookAgain(input: TouchRecheckInput): TouchRecheck {
  if (input.decision === 'ignore') return { settled: input.unanswered || input.anchorIsRead, recheckAt: null };
  if (input.decision === 'touch') return { settled: !input.touched, recheckAt: null };
  if (!input.insideTouchWindow) return READ_AGAIN;
  const seenAt = input.decision === 'start-waiting' ? input.now : input.readSeenAt;
  if (seenAt === null) return READ_AGAIN;
  return { settled: true, recheckAt: seenAt.getTime() + input.waitMinutes * MINUTE_MS };
}
