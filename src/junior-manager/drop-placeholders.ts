import type { JuniorReply } from '../claude/junior-reply-shared';

const ACTION_MARK = /\s*\[(\+|→)[^\]]*\]/g;
const PLACEHOLDER = /\[[^\]]*\]/;
export const SENTENCE_BREAK = /(?<=[.!?…\p{Extended_Pictographic}])\s+/u;
const ASK_MANAGER = 'Хвилинку, уточню для Вас 🙏';

/** A template word such as «[ціна]» must never reach a client: its sentence is dropped, and an empty answer goes to a manager. */
export function dropPlaceholders(reply: JuniorReply): JuniorReply {
  const text = reply.text.replace(ACTION_MARK, '').trim();
  if (!PLACEHOLDER.test(text)) return { ...reply, text };
  const clean = text.split(SENTENCE_BREAK).filter((sentence) => !PLACEHOLDER.test(sentence)).join(' ').trim();
  if (/[а-яіїєґ]/i.test(clean)) return { ...reply, text: clean };
  return { ...reply, text: ASK_MANAGER, handoff: 'manager', handoffReason: 'немає факту для відповіді' };
}
