import type { JuniorReply } from '../claude/junior-reply-shared';

import { dropDeliveryPrice } from './drop-delivery-price';

const REPLY: JuniorReply = { text: '', modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
const say = (text: string): string => dropDeliveryPrice({ ...REPLY, text }).text;

describe('dropDeliveryPrice', () => {
  it('does not name a made-up price of the delivery (2026-12-29)', () => {
    expect(say('Доставка за тарифами Нової пошти — зазвичай 70–120 грн залежно від міста 🌸 Як Вам вона?')).toBe('Доставка за тарифами Нової пошти 🌸 Як Вам вона?');
  });

  it('keeps the sums of the order', () => {
    ['Доставка Новою поштою, передплата 200 грн, решту 1595 грн на пошті 🌸', 'Вартість 3950 грн 💗 Доставка за тарифами Нової пошти'].forEach((text) => expect(say(text)).toBe(text));
  });
});
