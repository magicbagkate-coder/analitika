import type { Product } from './shop-data.types';

import { putStrapFirst, showsStrap, wantsOnShoulder } from './shoulder-wish';

const photo = (strapScore?: number): { colour: string; view: string; strapScore?: number } => ({ colour: 'BLACK', view: 'on_model', strapScore });
const CLUTCH: Product = { key: 'Y3112-P', title: '', names: [], price: 1, size: null, colours: [], photoIds: ['a', 'b', 'c', 'd'], photoTags: [photo(), photo(-94), photo(9), photo(18)] };

describe('wantsOnShoulder', () => {
  it('hears it in her words, in Russian too', () => {
    expect(['на плече краще', 'невеличка через плече', 'кросбоді', 'через плечо', 'з довгим ремінцем'].map(wantsOnShoulder)).toEqual([true, true, true, true, true]);
    expect(['чорна сумка', 'клатч у руку', 'ремінь є чоловічий?'].map(wantsOnShoulder)).toEqual([false, false, false]);
  });

  it('goes by her latest word', () => {
    expect(wantsOnShoulder('краще в руку / на плече')).toBe(false);
    expect(wantsOnShoulder('покажіть ще / на плече краще / клатч у руку')).toBe(true);
  });
});

describe('putStrapFirst', () => {
  it('puts the bag on the shoulder before the one in the hand (2026-12-30)', () => {
    expect(putStrapFirst(CLUTCH, [1, 2, 3, 4])).toEqual([4, 3, 1, 2]);
    expect([1, 2, 3].map((number) => showsStrap(CLUTCH, number))).toEqual([false, false, true]);
  });
});
