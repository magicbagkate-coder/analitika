import type { Product } from './shop-data.types';

import { pickVariedPhotos, varyPhotos } from './varied-photos';

const VIEWS: [string, string, string?][] = [
  ['COFFEE', 'on_model'],
  ['COFFEE', 'on_model'],
  ['COFFEE', 'front'],
  ['COFFEE', 'front'],
  ['COFFEE', 'front'],
  ['COFFEE', 'side'],
  ['COFFEE', 'back'],
  ['L.GREY', 'open', 'unsure'],
  ['L.GREY', 'open', 'yes'],
  ['BLACK', 'front'],
];
const PRODUCT: Product = { key: 'C1025H', title: '', names: [], price: 2950, size: null, colours: [], photoIds: VIEWS.map((_, index) => `p${index + 1}`), photoTags: VIEWS.map(([colour, view, sameModel]) => ({ colour, view, sameModel })) };
const nothingSent = (): boolean => false;

describe('varyPhotos', () => {
  it('turns three front shots into worn, front, back and open (owner, 2026-12-28)', () => {
    expect(varyPhotos({ product: PRODUCT, numbers: [3, 4, 5], wantsMore: true, isSent: nothingSent })).toEqual([1, 3, 7, 9]);
  });

  it('skips a kind she has already seen', () => {
    expect(varyPhotos({ product: PRODUCT, numbers: [4, 5], wantsMore: true, isSent: (photo) => photo === 'C1025H#3' })).toEqual([1, 7, 9]);
  });

  it('keeps one photo per colour when several colours are shown, and a single photo as it is', () => {
    expect(varyPhotos({ product: PRODUCT, numbers: [3, 4, 10], wantsMore: false, isSent: nothingSent })).toEqual([3, 10]);
    expect(varyPhotos({ product: PRODUCT, numbers: [4], wantsMore: false, isSent: nothingSent })).toEqual([4]);
  });

  it('answers «що всередині» with the open bag only', () => {
    expect(varyPhotos({ product: PRODUCT, numbers: [9], wantsMore: false, isSent: nothingSent })).toEqual([9]);
  });
});

describe('pickVariedPhotos', () => {
  it('gives one more photo when every kind was already sent', () => {
    const sent = ['C1025H#1', 'C1025H#3', 'C1025H#7', 'C1025H#9'];

    expect(pickVariedPhotos({ product: PRODUCT, colour: 'COFFEE', isSent: (photo) => sent.includes(photo) })).toEqual([2]);
  });

  it('sends nothing of a colour that has no photos but the inside', () => {
    expect(pickVariedPhotos({ product: { ...PRODUCT, photoIds: [], photoTags: [] }, colour: 'COFFEE', isSent: nothingSent })).toEqual([]);
  });
});
