import type { JuniorReply } from '../claude/junior-reply-shared';

import { fitOffersToWish } from './fit-offers-to-wish';

const fit = (clientText: string, texts: string[]): string[] => {
  const reply: JuniorReply = { text: '', offers: texts.map((text) => ({ text, article: 'A1', colour: '' })), modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
  return (fitOffersToWish({ reply, clientText }).offers ?? []).map((offer) => offer.text);
};

describe('fitOffersToWish', () => {
  it('drops another colour and a backpack offered instead of a bag (2026-12-28)', () => {
    expect(fit('потрібна сіра сумка / містка', ['Сірий рюкзак', 'Чорний шопер', 'Сіра сумочка'])).toEqual(['Сіра сумочка']);
  });

  it('keeps what is left when nothing fits better', () => {
    expect(fit('потрібна сіра сумка', ['Сірий рюкзак', 'Чорний шопер'])).toEqual(['Сірий рюкзак']);
    expect(fit('потрібна сіра сумка', ['Чорний шопер'])).toEqual(['Чорний шопер']);
  });

  it('allows each colour she named, in Russian too', () => {
    expect(fit('нужна чёрная или красная сумка', ['Чорна сумочка', 'Бордова сумочка', 'Зелена сумочка'])).toEqual(['Чорна сумочка', 'Бордова сумочка']);
  });

  it('leaves everything when she named no colour or asked for a backpack', () => {
    expect(fit('який є рюкзак?', ['Чорний рюкзак', 'Сірий рюкзак'])).toHaveLength(2);
  });
});
