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

  it('finds a model by the size written on a reel, though the card says it in words (2026-12-29)', () => {
    const bag: Product = { ...product({ key: 'Q6185', names: ['бочонок'], price: 3600 }), size: 'ширина 23 см, висота 16 см, глибина 9,5 см', sizeRecord: '16/9,5/23 см' };
    expect(searchProducts({ products: [...products, bag], query: '16/9,5/23' }).map((found) => found.key)).toEqual(['Q6185']);
  });

  it('leaves out what a laptop does not fit in, but not a model asked for by its article', () => {
    const small: Product = { ...product({ key: 'C0835B', names: ['сумка бочонок шкіра'], price: 2950 }), size: 'ширина 25 см, висота 16 см' };
    const big: Product = { ...product({ key: 'C1157H', names: ['сумка шопер шкіра'], price: 3600 }), size: 'ширина 38 см, висота 37 см' };
    const find = (query: string): string[] => searchProducts({ products: [small, big], query, wish: 'під ноутбук 15,6' }).map((found) => found.key);

    expect(find('сумка шкіра')).toEqual(['C1157H']);
    expect(find('C0835B')).toEqual(['C0835B']);
    expect(searchProducts({ products: [small, big], query: 'C0835B', wish: 'під ноутбук 15,6', mustFit: true })).toEqual([]);
  });

  it('goes by her latest word about the size, not by the agent\'s query (2026-12-30)', () => {
    const sized = (key: string, size: string): Product => ({ ...product({ key, names: ['сумка велика шкіра'], price: 2950 }), size });
    const products = [sized('A1', 'ширина 25 см, висота 16 см'), sized('B1', 'ширина 38 см, висота 37 см')];
    const find = (wish: string): string[] => searchProducts({ products, query: 'велика сумка', wish }).map((found) => found.key);

    expect(find('ще покажіть / а менша є? / велику на роботу')).toEqual(['A1']);
    expect(find('ще покажіть')).toEqual(['B1']);
  });

  it('puts a bag with a photo of the colour she named before an equal one without it (2026-12-29)', () => {
    const white = (key: string, tagged: boolean): Product => ({ key, title: '', names: ['клатч білий шкіра'], price: 2800, size: null, colours: [{ variant: `${key} WHITE`, available: 1, name: 'клатч білий шкіра' }], photoIds: ['p'], photoTags: [tagged ? { colour: 'WHITE', view: 'front' } : null] });

    expect(searchProducts({ products: [white('A1', false), white('B2', true)], query: 'білий клатч' }).map((product) => product.key)).toEqual(['B2', 'A1']);
  });

  it('puts a bag with flaws after the full-price ones and leaves it out when she wants none (2026-12-30)', () => {
    const brown = (key: string, variant: string): Product => ({ ...product({ key, names: ['сумка шоколад шкіра'], price: 2950 }), colours: [{ variant, available: 1, name: 'сумка шоколад шкіра' }] });
    const products = [brown('A1', 'A1 COFFEE_УЦІНКА'), brown('B1', 'B1 COFFEE')];
    const find = (wish: string): string[] => searchProducts({ products, query: 'шоколадна сумка', wish }).map((found) => found.key);

    expect(find('цікавить коричнева')).toEqual(['B1', 'A1']);
    expect(find('а без уцінок немає?')).toEqual(['B1']);
    expect(find('а зі знижкою є?')).toEqual(['A1', 'B1']);
  });

  it('gives backpacks only to a client who wants one, leather before textile (2026-12-30)', () => {
    const goods = [
      product({ key: 'C1157H', names: ['BALINA шоппер високий чорний шкіра'], price: 3600 }),
      product({ key: 'YX', names: ['BALINA рюкзак чорний великий текстиль+ шкіра'], price: 2800 }),
      product({ key: '18337', names: ['BALINA рюкзак клапан чорний шкіра'], price: 3500 }),
    ];

    expect(searchProducts({ products: goods, query: 'рюкзак чорний великий шкіра', wish: 'колір будь який / рюкзак, бажано шкіра' }).map((item) => item.key)).toEqual(['18337', 'YX']);
  });
});
