import type { JuniorReply } from '../claude/junior-reply-shared';

import { askOnly, COLOUR, SIZE } from './leading-question';

const DISLIKES = /не (?:дуже|очень)|не (?:с?подоба|нрав|понрав|зайшл|зашл|вража|впечатл|лежить|лежит|підійш|підход|подош|подход|моє|мо[її]|мое|мо[ёи])|не то(?![а-яіїєґ])|не те(?![а-яіїєґ])|не знаю/i;
/** She has already said what is wrong, or asks for something: then she gets an answer, not a question. */
const SAYS_WHAT = /\?|цін|цен[аыуе]|дорог|варт|розмір|размер|колір|кольор|цвет|форм|фасон|шкір|кож|замш|матеріал|материал|ремін|ремен|ручк|фурнітур|фурнитур|застіб|блискавк|інш|друг|перш|перв|трет|покаж|дякую|спасибі|спасибо|подума|подумаю|порад/i;
const MAX_LENGTH = 70;
const QUESTION = 'Підкажіть, що хотілося б інакше: форма, розмір чи відтінок?';
const ANSWER = `Розумію Вас 🌸 ${QUESTION} Підберу точніше 💗`;

/**
 * «Щось не дуже» after six bags got three more of the same (owner's test, 2026-12-30): once in a talk she is asked what to change.
 * Told nothing more, Alina goes on suggesting.
 */
export function askWhatIsWrong(params: { reply: JuniorReply; lastClientText: string; shopTexts: string[]; hasOffered: boolean }): JuniorReply {
  const { reply, lastClientText } = params;
  if (!params.hasOffered || reply.handoff !== 'none' || reply.sendOrderForm || lastClientText.length > MAX_LENGTH) return reply;
  if (!DISLIKES.test(lastClientText) || SAYS_WHAT.test(lastClientText) || COLOUR.test(lastClientText) || SIZE.test(lastClientText)) return reply;
  if (params.shopTexts.some((text) => text.includes(QUESTION))) return reply;
  return askOnly(reply, ANSWER);
}
