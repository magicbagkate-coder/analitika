import type { OneCRow } from './onec-stock.types';

import { reduceOneCRows } from './reduce-onec-rows';

const row = (overrides: Partial<OneCRow>): OneCRow => ({ article: 'L6150-E BLACK', model: 'L6150-E', name: 'bag', price: 2400, promo_price: null, stock_by_warehouse: [], ...overrides });

describe('reduceOneCRows', () => {
  it('counts only the four sale warehouses', () => {
    const { items } = reduceOneCRows([row({ stock_by_warehouse: [{ warehouse: 'Склад Раса', qty: 2 }, { warehouse: 'INSTAGRAM', qty: 1 }, { warehouse: 'Склад Галант 2', qty: 9 }] })]);
    expect(items).toEqual([{ name: 'bag', variant: 'L6150-E BLACK', model: 'L6150-E', available: 3 }]);
  });

  it('drops a variant that lies only in other warehouses', () => {
    const { items, prices } = reduceOneCRows([row({ stock_by_warehouse: [{ warehouse: 'Склад Галант 2', qty: 5 }] })]);
    expect(items).toEqual([]);
    expect(prices).toEqual({});
  });

  it('skips rows without an article and tolerates a missing warehouse list', () => {
    const rows = [row({ article: '' }), { ...row({}), stock_by_warehouse: undefined } as unknown as OneCRow];
    expect(reduceOneCRows(rows).items).toEqual([]);
  });

  it('writes the markdown mark the way our other files do and keeps the 1С price', () => {
    const { items, prices } = reduceOneCRows([row({ article: 'CM6428 IVORY_УЦЕНКА', model: 'CM6428', price: 595, stock_by_warehouse: [{ warehouse: 'Склад Раса', qty: 1 }] })]);
    expect(items[0].variant).toBe('CM6428 IVORY_УЦІНКА');
    expect(prices).toEqual({ 'CM6428 IVORY_УЦІНКА': 595 });
  });

  it('prefers the promo (Instagram) price over the regular one', () => {
    const { prices } = reduceOneCRows([row({ price: 3600, promo_price: 2600, stock_by_warehouse: [{ warehouse: 'Склад Раса', qty: 1 }] })]);
    expect(prices).toEqual({ 'L6150-E BLACK': 2600 });
  });
});
