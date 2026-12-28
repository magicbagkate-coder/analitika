import type { JuniorReply } from '../claude/junior-reply-shared';

import { SENTENCE_BREAK } from './drop-placeholders';

/** She herself wants to see something else: similar bags, another one, advice. */
const WANTS_OTHERS = /схож|подібн|похож|аналог|інш(у|і|а|ий|е)(?![а-яіїєґ])|друг(ую|ие|ая|ой)(?![а-яіїєґ])|підбер|підібр|подбер|порад|посовет|що ще|что ещ|які є|какие есть/i;
/** Questions a client with a screenshot cannot answer: the name, the price or the article of the bag on her own photo. */
const ASKS_FOR_NAME = /(підкаж|напиш|вкаж|нагада|скаж|пам['’]?ята)[^\n]*(назв|цін|артикул|допис)|(яка|який|яку)\s+(назв|цін|артикул)/i;
/** The photo shows the bag she wants, so its colour and size are not a question either. */
const ASKS_FOR_WISH = /(як(ий|ого|а|і|ої|у)|підкаж|обер|напиш)[^\n]*(кол[іь]|розмір)|(кол[іь]|розмір)[^\n]*\?/i;

export const CHECKING = 'Бачу, яка сумка Вам сподобалась 🌸 Уточню для Вас наявність і вартість саме цієї моделі та одразу напишу 💗';
const STILL_CHECKING = 'Вже уточнюю для Вас саме цю модель 🌸 Щойно дізнаюсь, одразу напишу 💗';

type UnknownPhotoParams = { reply: JuniorReply; photoUnresolved: boolean; clientText: string; shopTexts: string[] };

/**
 * She showed a bag and we did not recognise it. She was asked for the name, then for a colour and a size, as if there were no photo
 * (owner, 2026-12-28: «ты считаешь это логично?»). The photo already says what she wants: a manager names the bag, she only waits.
 */
export function answerUnknownPhoto(params: UnknownPhotoParams): JuniorReply {
  const { reply, clientText, shopTexts } = params;
  if (!params.photoUnresolved || WANTS_OTHERS.test(clientText)) return reply;
  const checking = shopTexts.some((said) => said.includes(CHECKING)) ? STILL_CHECKING : CHECKING;
  const offersOther = (reply.offers ?? []).length > 0;
  const sentences = `${reply.text}\n${reply.question ?? ''}`.trim().split(SENTENCE_BREAK);
  const kept = sentences.filter((sentence) => !ASKS_FOR_NAME.test(sentence) && !ASKS_FOR_WISH.test(sentence));
  if (!offersOther && kept.length === sentences.length) return reply;
  const answered = offersOther ? '' : kept.join(' ').trim();
  const text = /уточн/i.test(answered) ? answered : `${answered} ${checking}`.trim();
  return { ...reply, text, offers: [], question: '', modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'manager', handoffReason: 'не узнала сумку на фото клиентки: подскажите ей модель, наличие и цену' };
}
