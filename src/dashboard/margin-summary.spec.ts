import { buildPurchaseCosts } from '../onec-sales/purchase-costs';
import { marginPeriod, summarizeMargin } from './margin-summary';

const NOW = new Date('2026-12-21T10:00:00Z');
const costs = buildPurchaseCosts([{ date: '2026-01-01', article: 'A', barcode: '1', price: 400 }]);
const sale = (date: string, warehouse: string, article: string, sum: number) => ({ date, warehouse, lines: [{ article, barcode: null, qty: 1, sum }] });

type Totals = { revenue: number; returns: number; net: number; cost: number; margin: number; margin_pct: number | null; units: number; no_cost_sum: number };
type Summary = { window: string[]; this_week: Totals; last_week: Totals; days: Array<{ date: string }>; warehouses: Array<{ warehouse: string; net: number; margin: number }> };

describe('margin summary', () => {
  const summary = summarizeMargin({
    sales: [sale('2026-12-20', 'INSTAGRAM', 'A', 1000), sale('2026-12-19', 'Сайт', 'A', 1000), sale('2026-12-18', 'Сайт', 'B', 500), sale('2026-12-10', 'Сайт', 'A', 800), sale('2026-12-21', 'Сайт', 'A', 9000)],
    returns: [sale('2026-12-20', 'INSTAGRAM', 'A', 1000)],
    costs,
    now: NOW,
  }) as Summary;

  it('counts the last 7 finished days: a return takes back its revenue and cost, an unknown model stays out of the margin', () => {
    expect(summary.window).toEqual(['2026-12-14', '2026-12-20']);
    expect(summary.this_week).toEqual({ revenue: 2500, returns: 1000, net: 1500, cost: 400, margin: 600, margin_pct: 60, units: 2, no_cost_sum: 500 });
  });

  it('compares with the 7 days before and gives 14 days and the warehouses', () => {
    expect(summary.last_week).toMatchObject({ revenue: 800, cost: 400, margin: 400, margin_pct: 50 });
    expect(summary.days).toHaveLength(14);
    expect(summary.days[0].date).toBe('2026-12-07');
    expect(summary.warehouses.map((row) => [row.warehouse, row.net, row.margin])).toEqual([['Сайт', 1500, 600], ['INSTAGRAM', 0, 0]]);
  });

  it('leaves the «D-» line out of revenue and cost', () => {
    const notGoods = { date: '2026-12-20', warehouse: 'INSTAGRAM', lines: [{ article: 'D- 2002634705328', barcode: '2002634705328', qty: 1, sum: 1080 }] };
    const withIt = summarizeMargin({ sales: [notGoods], returns: [{ ...notGoods, lines: [{ ...notGoods.lines[0], barcode: null }] }], costs, now: NOW }) as Summary;
    expect(withIt.this_week).toMatchObject({ revenue: 0, returns: 0, cost: 0, units: 0 });
  });

  it('asks 1С for exactly those 14 days', () => {
    expect(marginPeriod(NOW)).toEqual({ from: '2026-12-07', to: '2026-12-20' });
  });
});
