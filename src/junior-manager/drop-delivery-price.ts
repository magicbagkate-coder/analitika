import type { JuniorReply } from '../claude/junior-reply-shared';

import { SENTENCE_BREAK } from './drop-placeholders';

const DELIVERY = /доставк|тариф/i;
const SUM = /\d+\s*(?:[–—-]\s*\d+\s*)?(?:грн|гривень|₴)/i;
/** Sums that belong to the order and not to the parcel. */
const OWN_SUM = /передплат|решт|сумк|сумочк|вартість (?!доставк)|замовлення/i;
const BY_TARIFF = 'Доставка за тарифами Нової пошти 🌸';

/** «Зазвичай 70–120 грн» about Nova Poshta was made up (rehearsal, 2026-12-29): the shop only says «за тарифами». */
export function dropDeliveryPrice(reply: JuniorReply): JuniorReply {
  const isInvented = (sentence: string): boolean => DELIVERY.test(sentence) && SUM.test(sentence) && !OWN_SUM.test(sentence);
  const sentences = reply.text.split(SENTENCE_BREAK);
  if (!sentences.some(isInvented)) return reply;
  const text = sentences.map((sentence) => (isInvented(sentence) ? BY_TARIFF : sentence)).join(' ');
  return { ...reply, text: text.replace(/🌸 🌸/gu, '🌸') };
}
