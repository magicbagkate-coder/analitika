import type { JuniorReply } from '../claude/junior-reply-shared';

import { planDispatch } from '../claude/dispatch-day';
import { SENTENCE_BREAK } from './drop-placeholders';

const SENDS = /відправ|надішлемо|вишлемо/i;
const TODAY = /сьогодні(?!шн)/i;
const TOMORROW = /завтра/i;
/** Her parcel may be packed, sent or unpaid: only a person can see that. */
const HAS_ORDER = /(вже|уже|вчора|вчера|раніше)[^.!?\n]*(замов|заказ|оплат|купи)|(замовила|замовляла|заказала|оплатила)[^.!?\n]*(вчора|вчера|вже|уже)|(моє|моё|мое)\s+(замовлення|заказ)|(моя|мою)\s+посил/i;

/** A promise «відправимо сьогодні» after noon, or «завтра» on a Friday, is replaced by the day worked out from the shop's rule (owner, 2026-12-28). */
export function correctDispatchDay(params: { reply: JuniorReply; lastClientText: string; now: Date }): JuniorReply {
  const { reply, now } = params;
  if (HAS_ORDER.test(params.lastClientText) && SENDS.test(reply.text) && reply.handoff === 'none' && !reply.sendOrderForm) {
    return { ...reply, text: 'Зараз уточню для Вас і одразу напишу 🌸', question: '', photosArticle: '', photoNumbers: [], handoff: 'manager', handoffReason: 'спрашивает об отправке уже оформленного заказа' };
  }
  const plan = planDispatch(now);
  const isWrong = (sentence: string): boolean => {
    if (!SENDS.test(sentence) || /\?/.test(sentence)) return false;
    // Before noon «сьогодні» holds only together with the condition about the payment.
    const wrongToday = TODAY.test(sentence) && !(plan.isToday && /12/.test(sentence));
    return wrongToday || (TOMORROW.test(sentence) && !plan.isTomorrow);
  };
  const sentences = reply.text.split(SENTENCE_BREAK);
  const firstWrong = sentences.findIndex(isWrong);
  if (firstWrong === -1) return reply;
  const text = sentences.flatMap((sentence, index) => (isWrong(sentence) ? (index === firstWrong ? [plan.sentence] : []) : [sentence])).join(' ');
  return { ...reply, text };
}
