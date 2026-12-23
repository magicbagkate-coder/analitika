import { buildPurchaseCosts } from '../onec-sales/purchase-costs';
import { marginPeriods, summarizeMargin } from './margin-summary';

const NOW = new Date('2026-12-21T10:00:00Z');
const costs = buildPurchaseCosts([{ date: '2026-01-01', article: 'A', barcode: '1', price: 400 }]);
const sale = (date: string, warehouse: string, article: string, sum: number) => ({ date, warehouse, lines: [{ article, barcode: null, qty: 1, sum }] });

type Totals = { revenue: number; returns: number; net: number; cost: number; margin: number; margin_pct: number | null; units: number; no_cost_sum: number };
type Warehouse = { warehouse: string; net: number; margin: number };
type Summary = { windows: { month: string[] }; month: Totals; previous_month: Totals; day: Totals; days: Array<{ date: string; net: number }>; instagram_days: Array<{ date: string; revenue: number; net: number }>; warehouses: { month: Warehouse[]; day: Warehouse[] } };

describe('margin summary', () => {
  const summary = summarizeMargin({
    sales: [sale('2026-12-20', 'INSTAGRAM', 'A', 1000), sale('2026-12-19', 'Сайт', 'A', 1000), sale('2026-12-18', 'Сайт', 'B', 500), sale('2026-11-10', 'Сайт', 'A', 800), sale('2026-11-25', 'Сайт', 'A', 7000), sale('2026-12-21', 'Сайт', 'A', 9000)],
    returns: [sale('2026-12-20', 'INSTAGRAM', 'A', 1000)],
    costs,
    now: NOW,
  }) as Summary;

  it('counts the month up to yesterday: a return takes back its revenue and cost, an unknown model stays out of the margin', () => {
    expect(summary.windows.month).toEqual(['2026-12-01', '2026-12-20']);
    expect(summary.month).toEqual({ revenue: 2500, returns: 1000, net: 1500, cost: 400, margin: 600, margin_pct: 60, units: 2, no_cost_sum: 500 });
  });

  it('compares with the same days of the month before and gives yesterday, each day and the warehouses', () => {
    expect(summary.previous_month).toMatchObject({ revenue: 800, cost: 400, margin: 400, margin_pct: 50 });
    expect(summary.day).toMatchObject({ revenue: 1000, returns: 1000, net: 0 });
    expect(summary.days).toHaveLength(20);
    expect(summary.days[0].date).toBe('2026-12-01');
    expect(summary.days[18]).toMatchObject({ date: '2026-12-19', net: 1000 });
    expect(summary.instagram_days[18]).toMatchObject({ date: '2026-12-19', net: 0 });
    expect(summary.instagram_days[19]).toMatchObject({ date: '2026-12-20', revenue: 1000, net: 0 });
    expect(summary.warehouses.month.map((row) => [row.warehouse, row.net, row.margin])).toEqual([['Сайт', 1500, 600], ['INSTAGRAM', 0, 0]]);
    expect(summary.warehouses.day.map((row) => row.warehouse)).toEqual(['INSTAGRAM']);
  });

  it('carries the Instagram money on to the end of the month, other warehouses left out', () => {
    const { instagram_pace: pace } = summarizeMargin({ sales: [sale('2026-12-05', 'INSTAGRAM', 'A', 2000), sale('2026-12-06', 'Сайт', 'A', 9000), sale('2026-11-25', 'INSTAGRAM', 'A', 1000)], returns: [], costs, now: NOW }) as { instagram_pace: { net: object; margin: object; margin_pct: object; points: object[] } };

    expect(pace.net).toEqual({ so_far: 2000, same_days_before: 0, per_day: 100, forecast: 2667, previous_full: 1000 });
    expect(pace.margin).toMatchObject({ so_far: 1600, forecast: 2133, previous_full: 600 });
    expect(pace.margin_pct).toMatchObject({ so_far: 80, forecast: 80, previous_full: 60 });
    expect(pace.points).toHaveLength(31);
  });

  it('leaves the «D-» line out of revenue and cost', () => {
    const notGoods = { date: '2026-12-20', warehouse: 'INSTAGRAM', lines: [{ article: 'D- 2002634705328', barcode: '2002634705328', qty: 1, sum: 1080 }] };
    const withIt = summarizeMargin({ sales: [notGoods], returns: [{ ...notGoods, lines: [{ ...notGoods.lines[0], barcode: null }] }], costs, now: NOW }) as Summary;
    expect(withIt.month).toMatchObject({ revenue: 0, returns: 0, cost: 0, units: 0 });
  });

  it('asks 1С for the two calendar months, one request each', () => {
    expect(marginPeriods(NOW)).toEqual([{ from: '2026-11-01', to: '2026-11-30' }, { from: '2026-12-01', to: '2026-12-20' }]);
  });
});
