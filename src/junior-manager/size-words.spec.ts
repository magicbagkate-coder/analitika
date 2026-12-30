import type { JuniorReply } from '../claude/junior-reply-shared';

import { asksSize } from './size-question';
import { describeDimensions, wordSizes } from './size-words';

const REPLY: JuniorReply = { text: '', offers: [], question: '', modelKey: '8911', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
const say = (text: string): string => wordSizes({ ...REPLY, text }).text;

describe('describeDimensions', () => {
  it('names each number of the staff record «height/depth/width»', () => {
    expect(describeDimensions('32.5/10/21')).toBe('ширина 21 см, висота 32.5 см, глибина 10 см');
    expect(describeDimensions('18/11/27 см')).toBe('ширина 27 см, висота 18 см, глибина 11 см');
  });

  it('keeps the width last when a note about it follows', () => {
    expect(describeDimensions('17/4/21 см по низу, 26 см верх')).toBe('висота 17 см, глибина 4 см, ширина 21 см по низу, 26 см верх');
  });

  it('does not give the depth of a bag measured empty (8911, 2026-12-29)', () => {
    const words = describeDimensions('13/1/22 см');
    expect(words).toContain('ширина 22 см, висота 13 см');
    expect(words).toContain('без речей вона пласка');
    expect(words).not.toContain('1 см,');
  });

  it('leaves other records as they are', () => {
    expect(describeDimensions('23/14 по низу/35 см')).toBe('23/14 по низу/35 см');
    expect(describeDimensions('42/37/18 см')).toBe('42/37/18 см');
  });
});

describe('wordSizes', () => {
  it('rewrites the numbers in what the client reads', () => {
    expect(say('Цей невеликий клатч — розмір 13/1/22 см, ремінець 107 см 🖤')).toBe('Цей невеликий клатч — ширина 22 см, висота 13 см, ремінець 107 см 🖤');
    expect(say('Розмір 20/9/27 см 🌸')).toBe('Ширина 27 см, висота 20 см, глибина 9 см 🌸');
    expect(say('Ширина 22 см, висота 13 см, глибина 1 см. Як Вам?')).toBe('Ширина 22 см, висота 13 см. Як Вам?');
  });

  it('does not call a bag flat next to its real depth', () => {
    expect(say('Цей клатч плаский: ширина 34 см, глибина 6 см')).toBe('Цей клатч: ширина 34 см, глибина 6 см');
    expect(say('Клатч плаский, ширина 22 см')).toBe('Клатч плаский, ширина 22 см');
  });

  it('says a pair of numbers in words (2026-12-30)', () => {
    expect(say('Рюкзак з клапаном, 27×31 см 🖤')).toBe('Рюкзак з клапаном, ширина 27 см, висота 31 см 🖤');
  });

  it('keeps a real depth, dates and the suggested bags', () => {
    expect(say('Глибина 12 см, відправка 29/12/2026')).toBe('Глибина 12 см, відправка 29/12/2026');
    expect(wordSizes({ ...REPLY, offers: [{ text: 'Клатч 13/1/22 см', article: '8911', colour: 'BLACK' }] }).offers?.[0].text).toBe('Клатч ширина 22 см, висота 13 см');
  });
});

describe('asksSize', () => {
  it('hears a question about the size or what fits in', () => {
    expect(['останній цікавий, який розмір?', 'чи вміститься телефон', 'а какие размеры'].every(asksSize)).toBe(true);
    expect(['яка ціна?', 'дякую, розмір підходить', 'є інший колір?'].some(asksSize)).toBe(false);
  });
});
