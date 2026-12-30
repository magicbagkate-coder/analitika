import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product, ProductColour } from './shop-data.types';

import { dropFalseMarkdown } from './drop-false-markdown';

const ON_SALE: ProductColour = { variant: '2003 BLACK', available: 2, price: 2360, fullPrice: 2950 };
const FLAWED: ProductColour = { variant: '2003 COFFEE_УЦІНКА', available: 1, price: 1900, fullPrice: 2950 };
const product = (colours: ProductColour[]): Product => ({ key: '2003', title: '', names: [], price: 2360, size: null, colours, photoIds: [] });
const say = (text: string, colours: ProductColour[]): string => {
  const reply: JuniorReply = { text, offers: [], modelKey: '2003', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
  return dropFalseMarkdown({ reply, product: product(colours) }).text;
};

describe('dropFalseMarkdown', () => {
  it('calls a new bag on sale discounted, not flawed (2026-12-30)', () => {
    expect(say('Чорна є така сама 🤍 Ця сумка з уцінкою, 2360 грн замість повної ціни 2950 грн, є нюанси. Показати ближче?', [ON_SALE])).toBe('Чорна є така сама 🤍 Вартість зі знижкою — 2360 грн замість 2950 грн 🌸 Показати ближче?');
  });

  it('keeps the word for a bag that really is marked down', () => {
    const text = 'Ця сумка з уцінкою, 1900 грн замість повної ціни 2950 грн, є нюанси.';
    expect(say(text, [ON_SALE, FLAWED])).toBe(text);
  });

  it('leaves an answer without a price alone', () => {
    expect(say('Є гарні варіанти без уцінки 🌸', [ON_SALE])).toBe('Є гарні варіанти без уцінки 🌸');
  });
});
