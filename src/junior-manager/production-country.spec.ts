import type { Product } from './shop-data.types';

import { describeProductionCountry } from './production-country';

const product = (names: string[]): Product => ({ key: 'M1', title: '', names, price: 1000, size: null, colours: [], photoIds: [] });

describe('describeProductionCountry', () => {
  it('names the country the owner gave for the brand', () => {
    expect(describeProductionCountry(product(['BALINA клатч чорний шкіра L6135 BLACK']))).toBe('Виробництво: фабричне, Китай');
    expect(describeProductionCountry(product(['TONY BELLUCCI сумка чорна шкіра 0440 BLACK']))).toBe('Виробництво: фабричне, Туреччина');
  });

  it('stays silent about a brand the owner has not spoken of', () => {
    expect(describeProductionCountry(product(['ALEX MIA сумка чорна шкіра 1 BLACK']))).toBe('');
    expect(describeProductionCountry(product([]))).toBe('');
  });
});
