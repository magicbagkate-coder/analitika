import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';

import { photosOfNamedColours } from './named-colour-photos';

const COLOURS = ['CREAM YELLOW', 'CREAM YELLOW', 'WHITE', 'WHITE', 'BLACK'];
const PRODUCT: Product = {
  key: 'Y3112-P', title: '', names: [], price: 2800, size: null,
  colours: ['CREAM YELLOW', 'WHITE', 'BLACK'].map((colour) => ({ variant: `Y3112-P ${colour}`, available: 1 })),
  photoIds: COLOURS.map((_, index) => `p${index + 1}`),
  photoTags: COLOURS.map((colour) => ({ colour, view: 'front' })),
};
const reply = (text: string, question = ''): JuniorReply => ({ text, question, modelKey: '', photosArticle: 'Y3112-P', photoNumbers: [1, 2], sendOrderForm: false, handoff: 'none', handoffReason: '' });

describe('photosOfNamedColours', () => {
  it('shows one photo of each colour her question offers (2026-12-28)', () => {
    expect(photosOfNamedColours({ product: PRODUCT, reply: reply('Надсилаю фото 💗', 'Кремовий чи білий? 🥰'), isUnsent: () => true })).toEqual([1, 3]);
    expect(photosOfNamedColours({ product: PRODUCT, reply: reply('Вартість 2800 грн. Який колір: чорний, кремовий чи білий?'), isUnsent: (n) => n !== 1 })).toEqual([5, 2, 3]);
  });

  it('does nothing when the question is not a choice of colours', () => {
    expect(photosOfNamedColours({ product: PRODUCT, reply: reply('Чорна, всередині біла підкладка. Як Вам?'), isUnsent: () => true })).toBeNull();
  });
});
