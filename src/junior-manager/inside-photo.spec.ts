import type { Product } from './shop-data.types';

import { neutralPhotoColour, pickInsidePhoto } from './inside-photo';

const BAG: Product = { key: '8911', title: '', names: [], price: 1795, size: null, colours: [{ variant: '8911 BLACK', available: 1, price: 1795 }], photoIds: ['a', 'b', 'c'], photoTags: [{ colour: 'BLACK', view: 'front' }, { colour: 'RED', view: 'open', sameModel: 'yes' }, { colour: 'BLACK', view: 'open', sameModel: 'yes' }] };
const pick = (product: Product, sent: string[]) => pickInsidePhoto({ product, isSent: (photo) => sent.includes(photo) });

describe('pickInsidePhoto', () => {
  it('prefers the open bag of the colour she is looking at', () => {
    expect(pick(BAG, ['8911#1'])).toEqual({ number: 3, isOtherColour: false });
  });

  it('says when only another colour is open', () => {
    const onlyRed: Product = { ...BAG, photoIds: ['a', 'b'], photoTags: (BAG.photoTags ?? []).slice(0, 2) };
    expect(pick(onlyRed, ['8911#1'])).toEqual({ number: 2, isOtherColour: true });
  });

  it('is null when she has seen the inside or no open photo is confirmed', () => {
    expect(pick(BAG, ['8911#2'])).toBeNull();
    expect(pick({ ...BAG, photoTags: [{ colour: 'BLACK', view: 'open' }, null, null] }, [])).toBeNull();
  });
});

describe('neutralPhotoColour', () => {
  const text = 'На фото шоколадний, але серединка однакова 💗';

  it('does not name the colour of a photo that was not sent', () => {
    expect(neutralPhotoColour({ text, meant: ['coffee'], sent: ['red'] })).toBe('На фото інший колір, але серединка однакова 💗');
  });

  it('keeps it when her photo went out or she named none', () => {
    expect(neutralPhotoColour({ text, meant: ['coffee'], sent: ['coffee'] })).toBe(text);
    expect(neutralPhotoColour({ text, meant: [], sent: ['red'] })).toBe(text);
  });
});
