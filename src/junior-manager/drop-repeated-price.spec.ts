import type { JuniorReply } from '../claude/junior-reply-shared';

import { dropRepeatedPrice } from './drop-repeated-price';

const REPLY: JuniorReply = { text: 'Ширина 22 см, висота 13 см 🖤 Вартість 1795 грн. Як Вам він?', offers: [], question: '', modelKey: '8911', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
const said = { client: '', hasPhoto: false, shop: ['Який Вам ближче? 🌸', 'Невеликий чорний клатч 🖤 Вартість 1795 грн'] };
const drop = (changes: { reply?: JuniorReply; lastClientText?: string; hasPhoto?: boolean }): string =>
  dropRepeatedPrice({ reply: changes.reply ?? REPLY, lastClientText: changes.lastClientText ?? 'останній цікавий, який розмір?', said: { ...said, hasPhoto: changes.hasPhoto ?? false }, offeredKeys: [] }).text;

describe('dropRepeatedPrice', () => {
  it('does not say again the price that stands right above', () => {
    expect(drop({})).toBe('Ширина 22 см, висота 13 см 🖤 Як Вам він?');
  });

  it('keeps it when she asks about money, when it is new, or when it may be another bag', () => {
    expect(drop({ lastClientText: 'який розмір і скільки коштує?' })).toBe(REPLY.text);
    expect(drop({ reply: { ...REPLY, text: 'Ширина 22 см 🖤 Вартість 2800 грн.' } })).toContain('2800');
    expect(drop({ hasPhoto: true })).toBe(REPLY.text);
    expect(drop({ reply: { ...REPLY, sendOrderForm: true } })).toBe(REPLY.text);
  });

  it('never leaves the answer empty', () => {
    expect(drop({ reply: { ...REPLY, text: 'Вартість 1795 грн 🖤' } })).toBe('Вартість 1795 грн 🖤');
  });
});
