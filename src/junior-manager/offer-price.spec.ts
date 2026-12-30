import type { Product, ProductColour } from './shop-data.types';

import { correctOfferPrice } from './offer-price';

const product: Product = { key: 'C1025H', title: '', names: [], price: 2950, size: null, colours: [], photoIds: [] };
const correct = (text: string, colour: ProductColour): string => correctOfferPrice({ text, product, colour });

describe('correctOfferPrice', () => {
  const marked: ProductColour = { variant: 'C1025H COFFEE_УЦІНКА', available: 1, price: 2360, fullPrice: 2950 };

  it('names the markdown when the full price was given for a marked-down bag (2026-12-28)', () => {
    expect(correct('Шкіряна сумочка через плече, два відділення 🤎 Вартість 2950 грн', marked)).toBe('Шкіряна сумочка через плече, два відділення 🤎 Ця сумочка з уцінкою, 2360 грн замість повної ціни 2950 грн, є нюанси 🌸');
  });

  it('also when the whole suggestion is one sentence', () => {
    expect(correct('Шкіряна сумочка через плече — 2950 грн', marked)).toBe('Шкіряна сумочка через плече. Ця сумочка з уцінкою, 2360 грн замість повної ціни 2950 грн, є нюанси 🌸');
  });

  it('names the discount with both prices', () => {
    expect(correct('Замшева сумочка. Вартість 2950 грн', { variant: 'C1025H BLACK', available: 1, price: 2950, salePrice: 1475 })).toBe('Замшева сумочка. Вартість зі знижкою — 1475 грн замість 2950 грн');
  });

  it('names a discount from the owner\'s sheet too', () => {
    expect(correct('Замшева сумочка. Вартість 1950 грн', { variant: 'C1025H BLACK', available: 1, price: 1950, fullPrice: 2950 })).toBe('Замшева сумочка. Вартість зі знижкою — 1950 грн замість 2950 грн');
  });

  it('leaves a right price alone and adds a missing one', () => {
    const regular: ProductColour = { variant: 'C1025H L.GREY', available: 9, price: 2950 };

    expect(correct('Шкіряна сумочка 🤍 Вартість 2 950 грн', regular)).toBe('Шкіряна сумочка 🤍 Вартість 2 950 грн');
    expect(correct('Шкіряна сумочка', regular)).toBe('Шкіряна сумочка. Вартість 2950 грн');
  });

  it('never calls a new bag on sale a flawed one, and names the price once (2026-12-30)', () => {
    const colour = { variant: '2003 COFFEE', available: 1, price: 2360, fullPrice: 2950 };
    const product = { key: '2003', title: '', names: [], price: 2360, size: null, colours: [colour], photoIds: [] };

    expect(correctOfferPrice({ text: 'Шоколадний бочонок 🤎 Ця з уцінкою — 2360 грн замість повної ціни 2950 грн, є нюанси', product, colour })).toBe('Шоколадний бочонок 🤎 Вартість зі знижкою — 2360 грн замість 2950 грн');
    expect(correctOfferPrice({ text: 'Шоколадний бочонок. Зі знижкою — 2360 грн замість 2950 грн. Вартість 2360 грн 🌸', product, colour })).toContain('бочонок. Вартість зі знижкою — 2360 грн замість 2950 грн');
  });
});
