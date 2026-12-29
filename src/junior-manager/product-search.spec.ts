import type { Product } from './shop-data.types';

import { searchProducts } from './product-search';

function product(params: { key: string; names: string[]; price: number | null; inStock?: boolean }): Product {
  const colours = params.inStock === false ? [] : [{ variant: `${params.key} BLACK`, available: 1 }];
  return { key: params.key, title: '', names: params.names, price: params.price, size: null, colours, photoIds: [] };
}

describe('searchProducts', () => {
  const products = [
    product({ key: 'M1103', names: ['BALINA сумка кросбоді чорний шкіра'], price: 3600 }),
    product({ key: 'C1202B', names: ['BALINA гаманець чорний шкіра'], price: 1900 }),
    product({ key: 'K1366', names: ['BALINA сумка чорний замш'], price: 3200, inStock: false }),
  ];

  it('finds a model by its article first', () => {
    expect(searchProducts({ products, query: 'M1103' })[0].key).toBe('M1103');
  });

  it('matches Ukrainian words whatever their ending ("чорна шкіряна сумка")', () => {
    expect(searchProducts({ products, query: 'чорна шкіряна сумка' }).map((item) => item.key)).toEqual(['M1103', 'C1202B']);
  });

  it('never offers what is out of stock, and keeps to the budget', () => {
    expect(searchProducts({ products, query: 'замш' })).toEqual([]);
    expect(searchProducts({ products, query: 'чорний', maxPrice: 2000 }).map((item) => item.key)).toEqual(['C1202B']);
  });

  it('finds a model by how it looks when its 1С name says something else (a drawstring bag called «планшет»)', () => {
    const bag = { ...product({ key: 'Y2695', names: ['BALINA планшет ручка плетена бордо шкіра'], price: 3500 }), look: 'М\u0027яка сумка-кісет зі шнурком, жата шкіра. Слова: кісет, мішок, ручка-коса' };
    expect(searchProducts({ products: [product({ key: 'M1103', names: ['сумка кросбоді'], price: 3600 }), bag], query: 'кісет мішок шнурок' }).map((found) => found.key)).toEqual(['Y2695']);
  });

  it('puts a bag with a photo of the colour she named before an equal one without it (2026-12-29)', () => {
    const white = (key: string, tagged: boolean): Product => ({ key, title: '', names: ['клатч білий шкіра'], price: 2800, size: null, colours: [{ variant: `${key} WHITE`, available: 1, name: 'клатч білий шкіра' }], photoIds: ['p'], photoTags: [tagged ? { colour: 'WHITE', view: 'front' } : null] });

    expect(searchProducts({ products: [white('A1', false), white('B2', true)], query: 'білий клатч' }).map((product) => product.key)).toEqual(['B2', 'A1']);
  });
});
