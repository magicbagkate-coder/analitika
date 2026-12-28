import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';

import { photosOfNamedColours } from './named-colour-photos';

const COLOURS = ['CREAM YELLOW', 'CREAM YELLOW', 'WHITE', 'WHITE', 'BLACK', 'MILK WHITE', 'L.GREY'];
const productOf = (...colours: string[]): Product => ({
  key: 'Y3112-P', title: '', names: [], price: 2800, size: null,
  colours: colours.map((colour) => ({ variant: `Y3112-P ${colour}`, available: 1 })),
  photoIds: COLOURS.map((_, index) => `p${index + 1}`),
  photoTags: COLOURS.map((colour) => ({ colour, view: 'front' })),
});
const PRODUCT = productOf('CREAM YELLOW', 'WHITE', 'BLACK');
const reply = (text: string, question = ''): JuniorReply => ({ text, question, modelKey: '', photosArticle: 'Y3112-P', photoNumbers: [1, 2], sendOrderForm: false, handoff: 'none', handoffReason: '' });
const choose = (product: Product, written: JuniorReply) => photosOfNamedColours({ product, reply: written, isUnsent: (n) => n !== 1 });

describe('photosOfNamedColours', () => {
  it('shows one photo of each colour she offers to choose from (2026-12-28)', () => {
    expect(choose(PRODUCT, reply('Надсилаю фото 💗', 'Кремовий чи білий? 🥰'))).toEqual({ askFirst: false, numbers: [2, 3] });
    expect(choose(PRODUCT, reply('Є чорний, кремовий і білий 🌸 Який Вам до душі?'))).toEqual({ askFirst: false, numbers: [5, 2, 3] });
    expect(choose(productOf('MILK WHITE', 'WHITE'), reply('Є молочний і білий. Який ближче?'))).toEqual({ askFirst: false, numbers: [6, 3] });
  });

  it('asks first when a colour has no photo or there are too many (owner, 2026-12-28)', () => {
    expect(choose(productOf('WHITE', 'COFFEE'), reply('Є білий і шоколадний 🌸 Який Вам до душі?'))).toEqual({ askFirst: true, numbers: [] });
    expect(choose(productOf('CREAM YELLOW', 'WHITE', 'BLACK', 'MILK WHITE', 'L.GREY'), reply('Є кремовий, білий, чорний, молочний і світло-сірий. Який?'))).toEqual({ askFirst: true, numbers: [] });
  });

  it('does nothing when no choice of colours is asked', () => {
    expect(choose(PRODUCT, reply('Чорна, всередині біла підкладка.'))).toBeNull();
    expect(choose(PRODUCT, reply('Є чорна 🖤 Як Вам?'))).toBeNull();
  });
});
