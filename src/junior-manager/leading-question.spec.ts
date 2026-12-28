import type { JuniorReply } from '../claude/junior-reply-shared';

import { askBeforeOffering } from './leading-question';

const REPLY: JuniorReply = { text: 'Показую 🌸', offers: [{ text: 'Сумочка', article: '2003', colour: 'COFFEE' }], question: '', modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
const ask = (clientText: string, rest: { shopTexts?: string[]; hasOffered?: boolean; modelKnown?: boolean } = {}): JuniorReply => askBeforeOffering({ reply: REPLY, clientText, shopTexts: rest.shopTexts ?? [], hasOffered: rest.hasOffered ?? false, modelKnown: rest.modelKnown ?? false });

describe('askBeforeOffering', () => {
  it.each(['Вітаю, потрібна шоколадна сумка', 'мені потрібна сіра сумка', 'нужна чёрная сумка', 'Хочу білу сумку'])('asks the size when only the colour is known: %s', (text) => {
    expect(ask(text)).toMatchObject({ offers: [], text: expect.stringContaining('Який розмір') });
    expect(ask(text).text).not.toContain('колір');
  });

  it.each(['Потрібна сумка під А4', 'нужна большая сумка', 'Є клатчі?'])('asks the colour when only the size is known: %s', (text) => {
    expect(ask(text)).toMatchObject({ offers: [], text: expect.stringContaining('Який колір розглядаєте') });
  });

  it('asks both in one sentence when nothing is known', () => {
    expect(ask('Мені потрібна сумка на кожен день').text).toMatch(/колір.*розмір.*\?$/);
    expect(ask('Шукаю рюкзак').text).toContain('ноутбук');
  });

  it.each(['Чорна сумка під А4', 'шоколадна, невелика через плече', 'Які є сумки зі знижкою?', 'Є сумки до 2500 грн?', 'чорна, розмір не знаю', 'Є C1025H?', 'Є гаманці?'])('shows the bags at once: %s', (text) => {
    expect(ask(text)).toBe(REPLY);
  });

  it('asks only once and never after bags were shown or a model is known', () => {
    expect(ask('чорна', { shopTexts: ['Який розмір Вам зручніше: невеличка чи містка?'] })).toBe(REPLY);
    expect(ask('чорна', { hasOffered: true })).toBe(REPLY);
    expect(ask('чорна', { modelKnown: true })).toBe(REPLY);
  });

  it('leaves an answer without suggestions alone', () => {
    const plain = { ...REPLY, offers: [] };

    expect(askBeforeOffering({ reply: plain, clientText: 'чорна', shopTexts: [], hasOffered: false, modelKnown: false })).toBe(plain);
  });
});
