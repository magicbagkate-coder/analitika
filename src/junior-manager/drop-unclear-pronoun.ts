import type { JuniorReply } from '../claude/junior-reply-shared';

const SENTENCE_BREAK = /(?<=[.!?…\p{Extended_Pictographic}])\s+/u;
/** «Світлий їй дуже личить»: she meant the bag, and the client asked «кому їй?» (owner's test, 2026-12-28). */
const UNCLEAR = /(^|[^а-яіїєґ])(їй|йому|ей|ему)\s[^.!?]*(личить|пасує|идет|идёт)|(личить|пасує)\s+(їй|йому)(?![а-яіїєґ])/i;
const PLAIN_PRAISE = 'Гарний вибір 🌸';

/** Takes such a sentence out; a reply that has nothing else keeps a plain praise. */
export function dropUnclearPronoun(reply: JuniorReply): JuniorReply {
  if (!UNCLEAR.test(reply.text)) return reply;
  const kept = reply.text.split(SENTENCE_BREAK).filter((sentence) => !UNCLEAR.test(sentence)).join(' ').replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, '');
  return { ...reply, text: `${PLAIN_PRAISE} ${kept}`.trim() };
}
