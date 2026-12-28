import type { Product } from './shop-data.types';

import { arrivalVectorId, findLookalikes, packVector, parseVectors, vectorLine } from './photo-vectors';

const product = (key: string, photoIds: string[], recognitionFiles: string[] = [], available = 1): Product => ({ key, title: '', names: [], price: 1, size: null, colours: available > 0 ? [{ variant: `${key} BLACK`, available }] : [], photoIds, recognitionFiles });
const VECTORS = new Map([
  ['closed', packVector([0, 1, 0])],
  ['open', packVector([1, 0.1, 0])],
  ['other', packVector([0.6, 0.6, 0])],
  ['sold', packVector([1, 0, 0])],
  [arrivalVectorId('YS1-black_p1.jpg'), packVector([0.5, 0, 0.8])],
]);

describe('findLookalikes', () => {
  const products = [product('Q1', ['other']), product('M1476', ['closed', 'open']), product('SOLD', ['sold'], [], 0), product('YS1', [], ['YS1-black_p1.jpg'])];

  it('puts the bag first by its closest photo, here the open one (M1476, 2026-12-28)', () => {
    const found = findLookalikes({ clientVectors: [packVector([1, 0, 0])], vectors: VECTORS, products, catalogueLimit: 1, arrivalLimit: 1 });
    expect(found.map((match) => [match.product.key, match.photoId, match.arrivalFile])).toEqual([['M1476', 'open', ''], ['YS1', '', 'YS1-black_p1.jpg']]);
  });

  it('suggests nothing without a client picture', () => {
    expect(findLookalikes({ clientVectors: [], vectors: VECTORS, products, catalogueLimit: 5, arrivalLimit: 5 })).toEqual([]);
  });
});

describe('parseVectors', () => {
  it('reads back what was written and skips a line cut short', () => {
    const vector = packVector([0.5, -1, 0]);
    expect(parseVectors(`${vectorLine('a', vector)}\n{"id":"b","v":"AA`)).toEqual(new Map([['a', vector]]));
  });
});
