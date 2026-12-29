import type { BasProduct } from '../mcp/mcp.types';

import { buildPurchaseCosts } from '../onec-sales/purchase-costs';
import { productsPeriod, summarizeProducts } from './products-summary';

const NOW = new Date('2026-12-21T10:00:00Z');
const sale = (date: string, warehouse: string, article: string, qty: number, barcode: string | null = null) => ({ date, warehouse, lines: [{ article, barcode, qty, sum: qty * 1000 }] });
const stock = (article: string, warehouses: Array<[string, number]>, barcodes: string[] = [], name = 'сумка трапец'): BasProduct => ({
  article, model: '', name, color: '', barcodes, price: null, promo_price: null, stock_free: 0,
  stock_by_warehouse: warehouses.map(([warehouse, qty]) => ({ warehouse, qty })), stock_sale_warehouses: 0, updated_at: null,
});

type Row = { article: string; photo_link?: string; sold_month: number; sold_day: number; sold_2w: number; sold_4w: number; stock: number | null; reels: number };
type Summary = { window_2w: string[]; window_4w: string[]; top: Row[]; top_day: Row[]; ending: Row[]; lying: Row[] };

describe('products summary from 1С', () => {
  const summary = summarizeProducts({
    sales: [
      sale('2026-12-20', 'INSTAGRAM', '1881-05 BLACK', 5),
      sale('2026-12-15', 'Сайт', '1881-05 black', 3),
      sale('2026-12-10', 'Склад Раса', 'Y2116F COFFEE', 2),
      sale('2026-12-01', 'INSTAGRAM', 'OLD SELLER', 4),
      sale('2026-12-19', 'INSTAGRAM', 'D- 2002634705328', 9, '2002634705328'),
    ],
    stock: [
      stock('1881-05 BLACK', [['INSTAGRAM', 2], ['Сайт', 1]], [], 'HIMAWARI рюкзак-сумка карм попереду чорний текстиль'),
      stock('Y2116F COFFEE', [['INSTAGRAM', 40]]),
      stock('LYING OLD', [['Склад Галант 2', 6], ['Склад _Одесса', 4], ['INSTAGRAM', 1]]),
      stock('LYING NEW', [['INSTAGRAM', 8]], ['111']),
      stock('СЕРТИФІКАТ ГАЛАНТ 1000', [['Склад Раса', 11]], [], 'СЕРТИФІКАТ ГАЛАНТ 1000'),
      stock('TB800-1 BLACK', [['Склад Раса', 12]], [], 'Рем TONY BELLUCCI TB800-1 BLACK'),
      stock('MARIO 1668', [['Склад Раса', 21]], [], 'Парасолька MARIO 1668 автомат чорний'),
      stock('D- 2002634705328', [['INSTAGRAM', 50]], ['2002634705328'], 'D- 2002634705328'),
    ],
    costs: buildPurchaseCosts([
      { date: '2026-10-01', article: 'LYING OLD', barcode: null, price: 300 },
      { date: '2026-10-01', article: 'LYING NEW', barcode: null, price: 300 },
      { date: '2026-12-10', article: 'OTHER NAME', barcode: '111', price: 300 },
    ]),
    reels: new Map([['1881-05 BLACK', 3]]),
    photoOf: ({ article }) => (article === '1881-05 BLACK' ? { photo: 'p', photo_link: 'l', colour: 'same' } : null),
    now: NOW,
  }) as Summary;

  it('takes 4 finished weeks, or the whole month when it is longer, in one 1С request', () => {
    expect(productsPeriod(NOW)).toEqual({ from: '2026-11-23', to: '2026-12-20' });
    expect(productsPeriod(new Date('2027-01-01T10:00:00Z'))).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(summary.window_2w).toEqual(['2026-12-07', '2026-12-20']);
  });

  it('sums every warehouse for sales, the four sale warehouses for stock (owner, 2026-12-29) and keeps only bags and backpacks of the 1С catalog', () => {
    expect(summary.top.map((row) => [row.article, row.sold_month, row.sold_day, row.stock, row.reels, row.photo_link])).toEqual([['1881-05 BLACK', 8, 5, 2, 3, 'l'], ['Y2116F COFFEE', 2, 0, 40, 0, undefined]]);
    expect(summary.top_day.map((row) => row.article)).toEqual(['1881-05 BLACK']);
  });

  it('lists a selling item with little stock as ending', () => {
    expect(summary.ending.map((row) => row.article)).toEqual(['1881-05 BLACK']);
  });

  it('lists unsold bags with stock of 5+ (no belts, umbrellas or certificates) only when its latest invoice, by article or barcode, is older than 4 weeks', () => {
    expect(summary.lying.map((row) => [row.article, row.stock])).toEqual([['LYING OLD', 5]]);
  });
});
