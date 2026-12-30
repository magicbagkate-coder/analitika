import type { JuniorReply } from '../claude/junior-reply-shared';

import { askBeforeOffering } from './leading-question';

const REPLY: JuniorReply = { text: 'Показую 🌸', offers: [{ text: 'Сумочка', article: '2003', colour: 'COFFEE' }], question: '', modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
const ask = (clientText: string, rest: { shopTexts?: string[]; hasOffered?: boolean; modelKnown?: boolean } = {}): JuniorReply => askBeforeOffering({ reply: REPLY, clientText, shopTexts: rest.shopTexts ?? [], hasOffered: rest.hasOffered ?? false, modelKnown: rest.modelKnown ?? false });

describe('askBeforeOffering', () => {
  it.each(['Вітаю, потрібна шоколадна сумка', 'мені потрібна сіра сумка', 'нужна чёрная сумка', 'Хочу білу сумку'])('asks the size when only the colour is known: %s', (text) => {
    expect(ask(text)).toMatchObject({ offers: [], text: expect.stringContaining('Який розмір') });
    expect(ask(text).text).not.toContain('колір');
  });

  it.each(['Потрібна сумка під А4', 'нужна большая сумка', 'рюкзак такий побільше', 'Є клатчі?'])('asks the colour when only the size is known: %s', (text) => {
    expect(ask(text)).toMatchObject({ offers: [], text: expect.stringContaining('Який колір розглядаєте') });
  });

  it('asks both in one sentence when nothing is known', () => {
    expect(ask('Мені потрібна сумка на кожен день').text).toMatch(/колір.*розмір.*\?$/);
    expect(ask('Шукаю рюкзак').text).toContain('ноутбук');
  });

  it.each(['Чорна сумка під А4', 'шоколадна, невелика через плече', 'Які є сумки зі знижкою?', 'Є сумки до 2500 грн?', 'чорна, розмір не знаю', 'Є C1025H?', 'Є гаманці?'])('shows the bags at once: %s', (text) => {
    expect(ask(text)).toBe(REPLY);
  });

  it('asks how big the laptop is, with the colour when it is unknown (owner, 2026-12-29)', () => {
    expect(ask('Вітаю, під ноутбук що є? Саме сумка').text).toBe('Підберу для Вас 🌸 На скільки дюймів у Вас ноутбук і який колір розглядаєте?');
    expect(ask('чорна сумка під ноутбук').text).toBe('Підберу для Вас 🌸 На скільки дюймів у Вас ноутбук?');
    expect(ask('під ноутбук / чорна', { shopTexts: ['Який розмір Вам зручніше: невеличка чи містка?'], hasOffered: true }).text).toContain('дюймів');
    expect(ask('чорна сумка під ноутбук 15,6')).toBe(REPLY);
    expect(ask('коричнева / під ноутбук', { shopTexts: ['На скільки дюймів у Вас ноутбук і який колір розглядаєте?'] })).toBe(REPLY);
    expect(ask('чорна під ноутбук, дюйми не знаю')).toBe(REPLY);
  });

  it('asks only once and never after bags were shown or a model is known', () => {
    expect(ask('чорна', { shopTexts: ['Який розмір Вам зручніше: невеличка чи містка?'] })).toBe(REPLY);
    expect(ask('чорна', { hasOffered: true })).toBe(REPLY);
    expect(ask('чорна', { modelKnown: true })).toBe(REPLY);
  });

  it('asks which light colour and how to carry it for a party (2026-12-29)', () => {
    expect(ask('Вітаю, чи є щось світле в наявності? на корпоратив').text).toBe('Світла сумочка на свято — дуже гарно 💗 Вам ближче біла, бежева чи світло-сіра? І що зручніше: клатч у руку чи невеличка через плече?');
    expect(ask('Потрібна чорна сумка на весілля').text).toBe('На свято підберу щось особливе 💗 Що зручніше: клатч у руку чи невеличка через плече?');
    expect(ask('Клатч на випускний').text).toBe('На свято підберу щось особливе 💗 Який колір розглядаєте?');
    expect(ask('Є щось темне?').text).toContain('чорна, шоколадна чи бордова');
    expect(ask('білий клатч на свято')).toBe(REPLY);
    expect(ask('щось світле', { shopTexts: ['Вам ближче біла, бежева чи світло-сіра?'] })).toBe(REPLY);
  });

  it('rewrites her own question about «щось світле», but not an answer about the delivery (2026-12-29)', () => {
    const own = { ...REPLY, offers: [], text: 'Світлих дуже гарно 💗 Який колір?' };
    const run = (clientText: string): string => askBeforeOffering({ reply: own, clientText, shopTexts: [], hasOffered: false, modelKnown: false }).text;

    expect(run('чи є щось світле?')).toContain('біла, бежева чи світло-сіра');
    expect(run('чи є щось світле і яка доставка?')).toBe(own.text);
  });

  it('leaves an answer without suggestions alone', () => {
    const plain = { ...REPLY, offers: [] };

    expect(askBeforeOffering({ reply: plain, clientText: 'чорна', shopTexts: [], hasOffered: false, modelKnown: false })).toBe(plain);
  });
});
