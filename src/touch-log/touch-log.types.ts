/**
 * watching: the bot waits for the hour after "read". pending_approval: the owner was asked.
 * sending: a send is in progress. sent / uncertain: a touch was made (uncertain = delivery unknown).
 * rejected: Sitniks refused the video, nothing reached the client. skipped: the owner said no, or the dialog itself said no touch (see skipReason).
 * stale: the chat moved on (the client wrote, or another manager message came) before the touch.
 */
export type TouchState = 'watching' | 'pending_approval' | 'sending' | 'sent' | 'uncertain' | 'rejected' | 'skipped' | 'stale';

export type NewTouchAttempt = {
  chatId: string;
  anchorMessageId: string;
  clientName: string;
  sourceStatus: string;
  readSeenAt: Date | null;
};

/** One of the owner's corrections, as the writer sees it: what the bot wrote, and what she made of it. */
export type CorrectionExample = { original: string; corrected: string };

export type PlannedVideo = { fileId: string; fileName: string; article: string };

/** What the bot decided to send, saved before asking the owner or sending. */
export type TouchPlan = {
  /** The articles of the touch as the manager wrote them, joined with commas. */
  article: string;
  /** One video per article, in the order written (owner, 2026-11-26). */
  videos: PlannedVideo[];
  /** Articles of the note that have no video in the folder: left out of the touch, listed in the owner's sheet. */
  missingVideos: string[];
  messageText: string;
};
