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
});
