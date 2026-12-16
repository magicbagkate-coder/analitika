import type { Product } from './shop-data.types';

import { formatProductCard } from './format-product-card';

const product = (names: string[]): Product => ({ key: '9001', title: '', names, price: 1495, size: null, colours: [], photoIds: [] });

describe('formatProductCard', () => {
  it('names the Himawari material as water-repellent textile', () => {
    expect(formatProductCard(product(["HIMAWARI рюкзак-сумка об'ємн карм попереду чорний текстиль 9001-01 BLACK"]))).toContain('водовідштовхувальний текстиль');
  });

  it('adds nothing about the material for other brands', () => {
    expect(formatProductCard(product(['BALINA клатч чорний шкіра L6135 BLACK']))).not.toContain('водовідштовхувальний');
  });

  it('shows what the model is for, from the shop site', () => {
    expect(formatProductCard({ ...product(['HIMAWARI рюкзак']), features: 'Є кріплення на ручку валізи' })).toContain('Особливості (з сайту магазину): Є кріплення на ручку валізи');
  });
});
