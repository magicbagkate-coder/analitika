import type { JuniorReply } from '../claude/junior-reply-shared';

import { SENTENCE_BREAK } from './drop-placeholders';

const STOCK_PROMISE = /уточн[юі][^.!?]*наявн/i;

/** «Уточню наявність шоколадного» about the bag she had just shown in that colour (rehearsal, 2026-12-29): the stock is in the card, and nobody was called. */
export function dropStockPromise(reply: JuniorReply): JuniorReply {
  if (reply.handoff !== 'none' || !STOCK_PROMISE.test(reply.text)) return reply;
  const text = reply.text.split(SENTENCE_BREAK).filter((sentence) => !STOCK_PROMISE.test(sentence)).join(' ').trim();
  return text.length > 0 ? { ...reply, text } : reply;
}
