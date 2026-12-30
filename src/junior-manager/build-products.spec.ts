import { buildProducts, findProductKey } from './build-products';

describe('findProductKey', () => {
  it('picks the longest key the variant starts with', () => {
    expect(findProductKey({ label: '124S-01 BLACK', keys: ['124', '124S'] })).toBe('124S');
  });

  it('puts a colour code after a separator under the model ("1881-15 CAPPUCCINO" → "1881")', () => {
    expect(findProductKey({ label: '1881-15 CAPPUCCINO', model: '1881-15', keys: ['1881'] })).toBe('1881');
  });

  it('does not put "1245-05" under "124"', () => {
    expect(findProductKey({ label: '1245-05 GREY', keys: ['124'] })).toBeNull();
  });

  it('matches across spaces and dashes (stock "C1035 F BLACK" to photo key "C1035F")', () => {
    expect(findProductKey({ label: 'C1035 F BLACK', model: 'C1035', keys: ['C1035F', 'C1035'] })).toBe('C1035F');
  });

  it('does not take "18297 COFFEE" for the suede "18297-C" (2026-12-30)', () => {
    expect(findProductKey({ label: '18297 COFFEE', model: '18297', keys: ['18297', '18297-C'] })).toBe('18297');
  });
});

describe('buildProducts', () => {
  it('keeps Y9091-BL apart from Y9091 with its own size, but not a lone Y9761P (2026-12-28)', () => {
    const item = (variant: string) => ({ name: variant, variant, model: variant.split(' ')[0], available: 1 });
    const products = buildProducts({
      stock: ['Y9091 BLACK', 'Y9091-BL D.WINE', 'Y9761P BLACK'].map(item),
      reserved: [], sale: [], catalogPrices: {}, invoicePrices: {},
      photos: { Y9091: [{ n: 1, id: 'a' }], Y9761: [{ n: 1, id: 'b' }], Y: [{ n: 1, id: 'c' }] },
      sizes: [{ article: 'Y9091', size: '20/11/28 см', handle: null, strap: null }, { article: 'Y9091-BL', size: '18/10/26 см', handle: null, strap: null }],
    });
    const inStock = products.filter((product) => product.colours.length > 0).map((product) => [product.key, product.size, product.photoIds.length]);

    expect(inStock).toEqual([['Y9091', 'ширина 28 см, висота 20 см, глибина 11 см', 1], ['Y9761', null, 1], ['Y9091-BL', 'ширина 26 см, висота 18 см, глибина 10 см', 0]]);
  });

  const photos = { M1103: [{ n: 1, id: 'a' }, { n: 2, id: 'b' }], K1366: [{ n: 1, id: 'c' }] };
  const stock = [
    { name: 'BALINA сумка чорний шкіра M1103 BLACK', variant: 'M1103 BLACK', model: 'M1103', available: 1 },
    { name: 'BALINA сумка кавовий шкіра M1103 COFFEE', variant: 'M1103 COFFEE', model: 'M1103', available: 0 },
    { name: 'AKA пояс', variant: 'AKA 428 BROWN', model: 'AKA428', available: 2 },
  ];

  it('joins stock, size and the -50% list; sold-out colours are left out; CRM price until 1С', () => {
    const products = buildProducts({
      stock,
      reserved: [],
      photos,
      sizes: [{ article: 'M1103', size: '17/14/33 см', handle: 'ручка 62 см', strap: null }],
      sale: [{ variant: 'M1103 BLACK', salePrice: 1800 }],
      catalogPrices: { M1103: { price: 3600 } },
      invoicePrices: { M1103: 3600 },
    });
    const bag = products.find((product) => product.key === 'M1103');

    expect(bag).toMatchObject({ price: 3600, size: 'ширина 33 см, висота 17 см, глибина 14 см, ручка 62 см', photoIds: ['a', 'b'] });
    expect(bag?.colours).toEqual([{ variant: 'M1103 BLACK', available: 1, salePrice: 1800, name: 'BALINA сумка чорний шкіра M1103 BLACK' }]);
  });

  it('takes open orders off the stock: a colour fully reserved is not offered', () => {
    const products = buildProducts({ stock, reserved: [{ variant: 'M1103 BLACK', quantity: 1 }, { variant: 'AKA 428 BROWN', quantity: 1 }], photos, sizes: [], sale: [], catalogPrices: {}, invoicePrices: {} });

    expect(products.find((product) => product.key === 'M1103')?.colours).toEqual([]);
    expect(products.find((product) => product.key === 'AKA428')?.colours).toEqual([{ variant: 'AKA 428 BROWN', available: 1, salePrice: undefined, name: 'AKA пояс' }]);
  });

  it('takes an order without the 1С suffix off the suffixed variant ("9001-01 BLACK" → "9001-01 BLACK АКЦІЯ")', () => {
    const promo = [{ name: 'HIMAWARI рюкзак', variant: '9001-01 BLACK АКЦІЯ', model: '9001-01', available: 2 }];
    const products = buildProducts({ stock: promo, reserved: [{ variant: '9001-01 BLACK', quantity: 2 }], photos: {}, sizes: [], sale: [], catalogPrices: {}, invoicePrices: {} });

    expect(products.flatMap((product) => product.colours)).toEqual([]);
  });

  it('finds the size of a model whose article was typed with Cyrillic lookalike letters in the sizes group', () => {
    // "М1103" below has a Cyrillic М: the owner's sizes group is full of these.
    const products = buildProducts({ stock, reserved: [], photos, sizes: [{ article: 'М1103', size: '17/14/33 см', handle: null, strap: null }], sale: [], catalogPrices: {}, invoicePrices: {} });
    expect(products.find((product) => product.key === 'M1103')?.size).toBe('ширина 33 см, висота 17 см, глибина 14 см');
  });

  it('gives a size written for the family article (G07) to its models (G07.355) that have no size of their own', () => {
    const family = [{ name: 'TONY BELLUCCI трапец', variant: 'G07.355 BROWN', model: 'G07.355', available: 1 }];
    const products = buildProducts({ stock: family, reserved: [], photos: {}, sizes: [{ article: 'G07', size: '19/12/27 см', handle: null, strap: null }], sale: [], catalogPrices: {}, invoicePrices: {} });
    expect(products.find((product) => product.key === 'G07.355')?.size).toBe('ширина 27 см, висота 19 см, глибина 12 см');
  });

  it('names no price when the CRM catalogue and the invoice disagree', () => {
    const products = buildProducts({ stock, reserved: [], photos, sizes: [], sale: [], catalogPrices: { M1103: { price: 3600 } }, invoicePrices: { M1103: 3950 } });
    expect(products.find((product) => product.key === 'M1103')?.price).toBeNull();
  });

  it('keeps photo-only models (out of stock) and stock-only models (no photos)', () => {
    const products = buildProducts({ stock, reserved: [], photos, sizes: [], sale: [], catalogPrices: {}, invoicePrices: {} });

    expect(products.find((product) => product.key === 'K1366')?.colours).toEqual([]);
    expect(products.find((product) => product.key === 'AKA428')?.photoIds).toEqual([]);
  });
});
