import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product, ProductColour } from './shop-data.types';

import { describeMarkdown, explainMarkdown } from './markdown-price';

const markedDown: ProductColour = { variant: 'G07.355 BROWN_УЦІНКА', available: 1, price: 4400, fullPrice: 5500 };
const bag = (colours: ProductColour[]): Product => ({ key: 'G07.355', title: '', names: [], price: 4400, size: null, colours, photoIds: [] });
const reply = (text: string): JuniorReply => ({ text, modelKey: 'G07.355', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' });

describe('markdown price', () => {
  it('shows the full price and the warning in the card, only for a marked-down colour', () => {
    expect(describeMarkdown(markedDown)).toContain('4400 грн замість повної ціни 5500 грн');
    expect(describeMarkdown({ variant: 'G07.355 BROWN', available: 1, price: 5500 })).toBe('');
  });

  it('adds the explanation when the reply names the marked-down price as if it were the normal one', () => {
    const text = explainMarkdown({ reply: reply('Вартість 4 400 грн, залишилась 1 шт. Оформлюємо для Вас?'), product: bag([markedDown]) }).text;
    expect(text).toContain('з уцінкою, тому 4400 грн замість повної ціни 5500 грн');
  });

  it('leaves a reply that already says it, names no such price, or is about a normal colour', () => {
    const said = reply('Ця сумка з уцінкою — 4400 грн замість 5500, є нюанси');
    expect(explainMarkdown({ reply: said, product: bag([markedDown]) })).toBe(said);
    const silent = reply('Так, є в наявності 🌸');
    expect(explainMarkdown({ reply: silent, product: bag([markedDown]) })).toBe(silent);
    const normal = reply('Вартість 5500 грн');
    expect(explainMarkdown({ reply: normal, product: bag([markedDown, { variant: 'G07.355 BLACK', available: 2, price: 5500 }]) })).toBe(normal);
    expect(explainMarkdown({ reply: normal, product: null })).toBe(normal);
  });
});
