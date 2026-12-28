import type { Product } from './shop-data.types';

import { findOfferColour } from './offer-colour';

const PRODUCT: Product = {
  key: 'C1025H',
  title: '',
  names: [],
  price: 2950,
  size: null,
  colours: [
    { variant: 'C1025H L.GREY', available: 9, name: 'BALINA клатч с.сірий шкіра C1025H L.GREY' },
    { variant: 'C1025H COFFEE_УЦІНКА', available: 1, name: 'BALINA клатч шоколад шкіра C1025H COFFEE' },
  ],
  photoIds: ['g', 'c'],
  photoTags: [{ colour: 'L.GREY', view: 'front' }, { colour: 'COFFEE', view: 'front' }],
};
const find = (wanted: string, text: string): string | undefined => findOfferColour({ product: PRODUCT, wanted, text })?.variant;

describe('findOfferColour', () => {
  it('takes the colour from the text when the model named none (2026-12-28: a grey photo under «шоколадна»)', () => {
    expect(find('', 'Шоколадна сумочка через плече')).toBe('C1025H COFFEE_УЦІНКА');
  });

  it('believes the text when it contradicts the named colour', () => {
    expect(find('L.GREY', 'Шоколадна сумочка через плече')).toBe('C1025H COFFEE_УЦІНКА');
  });

  it('finds nothing when that colour is not in stock', () => {
    expect(find('', 'Чорна сумочка через плече')).toBeUndefined();
    expect(find('BLACK', 'Сумочка через плече')).toBeUndefined();
  });

  it('uses the named colour, or the first one with a photo when no colour is mentioned', () => {
    expect(find('COFFEE', 'Сумочка через плече')).toBe('C1025H COFFEE_УЦІНКА');
    expect(find('', 'Сумочка через плече')).toBe('C1025H L.GREY');
  });
});
