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

  it('puts a bag of each colour she named first (2026-12-29)', () => {
    expect(fit('білий колір чи бежевий, можна сірий, типу клатч', ['Білий клатч', 'Біла сумочка', 'Сіро-бежевий клатч', 'Бежева сумочка'])).toEqual(['Білий клатч', 'Сіро-бежевий клатч', 'Бежева сумочка', 'Біла сумочка']);
  });

  it('takes a milky bag for a white one, but not a taupe one (2026-12-29)', () => {
    expect(fit('біла, через плече', ['Сумочка кольору тауп', 'Молочний клатч', 'Кремова сумочка'])).toEqual(['Молочний клатч', 'Кремова сумочка']);
  });

  it('drops a shopper for a party and a clutch for a laptop (2026-12-29)', () => {
    expect(fit('світле на корпоратив', ['Білий клатч', 'Молочний шопер'])).toEqual(['Білий клатч']);
    expect(fit('чорна, щоб ноутбук вміщався', ['Чорний шопер', 'Чорний клатч', 'Чорна замшева сумочка через плече'])).toEqual(['Чорний шопер']);
  });

  it('does not add a shopper to the backpacks, and says what the bag must hold (2026-12-29)', () => {
    expect(fit('рюкзак під ноутбук 15.6, чорний', ['Чорний рюкзак', 'Чорний шопер'])).toEqual(['Чорний рюкзак']);
    const reply: JuniorReply = { text: '', offers: [{ text: 'Шопер', article: 'A1', colour: '' }], modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
    expect(fitOffersToWish({ reply, clientText: 'під ноутбук 14' }).mustFit).toEqual({ long: 34, short: 24, inches: 14 });
  });

  it('keeps a small bag when she asks for a smaller one after a big one (2026-12-30)', () => {
    expect(fit('а менша є? / велика шоколадна на роботу', ['Шоколадний клатч', 'Шоколадна сумочка'])).toHaveLength(2);
  });

  it('leaves everything when she named no colour or asked for a backpack', () => {
    expect(fit('який є рюкзак?', ['Чорний рюкзак', 'Сірий рюкзак'])).toHaveLength(2);
  });

  it('goes by the colour she named last (2026-12-30)', () => {
    expect(fit('а чорне що є? / цікавить коричнева через плече', ['Шоколадна сумочка', 'Чорна сумочка'])).toEqual(['Чорна сумочка']);
  });
});
