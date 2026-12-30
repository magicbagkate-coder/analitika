import type { JuniorReply } from '../claude/junior-reply-shared';

import { askOnly } from './leading-question';
import { readMarkdownWish } from './markdown-wish';

const SAID_FLAWED = /уцін|уцен|нюанс/i;
const ANSWER = 'Це нові сумочки, без дефектів 🌸 Просто на деякі зараз діє знижка 💗 Яка Вам ближче?';

/** «А без уцінок немає?» about new bags on sale: she takes the discount for a flaw (owner's test, 2026-12-30). */
export function explainDiscount(params: { reply: JuniorReply; lastClientText: string; shopTexts: string[]; hasOffered: boolean }): JuniorReply {
  const { reply, shopTexts } = params;
  const hasNamedDiscount = shopTexts.some((text) => /зі знижкою/i.test(text));
  if (!params.hasOffered || !hasNamedDiscount || shopTexts.some((text) => SAID_FLAWED.test(text) || text === ANSWER)) return reply;
  return readMarkdownWish(params.lastClientText) === 'none' ? askOnly(reply, ANSWER) : reply;
}
