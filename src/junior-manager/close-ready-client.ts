import type { JuniorReply } from '../claude/junior-reply-shared';

import { SENTENCE_BREAK } from './drop-placeholders';
import { saysBuying } from './soften-early-close';

/** Her last messages: a wish to buy said long ago may have cooled down. */
const RECENT_MESSAGES = 3;
const HESITATES = /подума|порад(жу|ит)|посовет|пізніше|позже|не зараз|не сейчас|дорог|інш(у|ий|а|і|ої)(?![а-яіїєґ])|друг(ую|ой|ая|ие)(?![а-яіїєґ])|не підход|не подход|не потрібн|не нужн|дякую,?\s+ні/i;
/** «Як Вам ця модель?» to a client who has agreed to it: «зачем она спросила… тут надо закрывать» (owner, 2026-12-29). */
const LIKE_QUESTION = /[^.!?\n\p{Extended_Pictographic}\uFE0F]*(?:як вам|маєте ще (?:за)?питання)[^.!?\n]*\?/giu;
const ORDER_QUESTION = /[^.!?\n\p{Extended_Pictographic}\uFE0F]*(?:оформл|анкет)[^.!?\n]*\?/giu;
/** The order form is out already: she is filling it in. */
const ORDER_FORM = /ПІБ отримувача/i;
const ASKS_FORM_AGAIN = /(ще|еще|ещё) раз|анкет|які дані|какие данные|що (писати|вказати|треба|потрібно)|что (писать|указать|нужно)/i;
const WAITING = 'Чекаю на Ваші дані для замовлення 🌸';
/** «Два раза „оформлюємо замовлення“ нехорошо звучит» (owner, 2026-12-29): each next offer is worded anew, and there are only two. */
const CLOSINGS = ['Оформлюємо замовлення? 🌸', 'Надіслати Вам анкету для замовлення? 🌸'];

type CloseParams = { reply: JuniorReply; clientText: string; lastClientText: string; shopTexts: string[]; modelKnown: boolean };

/** How many times the shop has offered to place the order in this conversation. */
export const countOrderOffers = (shopTexts: string[]): number => shopTexts.filter((text) => text.search(ORDER_QUESTION) !== -1).length;

function withoutQuestions(reply: JuniorReply, unwanted: RegExp): JuniorReply {
  const text = reply.text.replace(unwanted, '').replace(/ {2,}/g, ' ').trim();
  const question = (reply.question ?? '').replace(unwanted, '').replace(/^[\s\p{Extended_Pictographic}\uFE0F]+$/u, '').trim();
  return text.length > 0 ? { ...reply, text, question } : reply;
}

/** «При отриманні хочу, а довго їде?» after the form brought the whole form again (rehearsal, 2026-12-29). */
function waitForForm(params: { reply: JuniorReply; lastClientText: string }): JuniorReply {
  const { reply, lastClientText } = params;
  if (ASKS_FORM_AGAIN.test(lastClientText)) return reply;
  if (!reply.sendOrderForm) return withoutQuestions(reply, ORDER_QUESTION);
  const answer = reply.text.split(SENTENCE_BREAK).filter((sentence) => !/оформл|анкет/i.test(sentence)).join(' ').trim();
  return { ...reply, sendOrderForm: false, question: '', text: `${answer} ${WAITING}`.trim() };
}

/** The bag suits the client, or she asks how to pay: the answer ends with the offer to place the order, not with one more open question. */
export function closeReadyClient(params: CloseParams): JuniorReply {
  const { reply, lastClientText, shopTexts } = params;
  if (reply.handoff !== 'none' || (reply.offers ?? []).length > 0) return reply;
  if (shopTexts.some((text) => ORDER_FORM.test(text))) return waitForForm({ reply, lastClientText });
  if (reply.sendOrderForm || (!params.modelKnown && reply.modelKey.length === 0)) return reply;
  const recent = params.clientText.split(' / ').slice(0, RECENT_MESSAGES).join(' / ');
  if (!saysBuying(recent) || HESITATES.test(lastClientText)) return reply;
  const offered = countOrderOffers(shopTexts);
  const opened = withoutQuestions(reply, LIKE_QUESTION);
  const { text, question = '' } = offered > 0 ? withoutQuestions(opened, ORDER_QUESTION) : opened;
  // Another question of hers stays: the colour or the way to pay is still to be chosen.
  if (text.includes('?') || question.includes('?')) return { ...reply, text, question };
  return { ...reply, text: `${text} ${CLOSINGS[offered] ?? ''}`.trim(), question: '' };
}
