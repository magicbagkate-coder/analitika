import type { StatisticsDay } from './parse-statistics';

import { summarizeSales } from './sales-summary';

const NOW = new Date('2026-12-22T08:00:00Z');
const day = (date: string, leads: number, target: number, sold: number): StatisticsDay => ({ date, leads, target, sold, live: 0, exchanges: 0, sources: [{ source: 'Instagram 1', leads, target, orders: sold }], shifts: [] });
type Totals = { leads: number; target: number; sold: number; conversion: number | null };
type Summary = { month: Totals; previous_month: Totals; day: Totals; previous_day: Totals; windows: { day: string[] }; by_source: { month: Array<{ orders: number }>; day: Array<{ orders: number }> } };

describe('sales summary', () => {
  const days = [day('2026-11-05', 100, 50, 5), day('2026-11-25', 900, 900, 90), day('2026-12-01', 200, 100, 20), day('2026-12-20', 100, 50, 10), day('2026-12-21', 300, 100, 12)];

  it('gives the month and the last finished day apart, today left out', () => {
    const summary = summarizeSales({ days: [...days, day('2026-12-22', 40, 10, 1)], now: NOW }) as Summary;
    expect(summary.month).toEqual({ leads: 600, target: 250, sold: 42, conversion: 16.8 });
    expect(summary.previous_month).toEqual({ leads: 100, target: 50, sold: 5, conversion: 10 });
    expect(summary.day).toEqual({ leads: 300, target: 100, sold: 12, conversion: 12 });
    expect(summary.previous_day.sold).toBe(10);
    expect([summary.by_source.month[0].orders, summary.by_source.day[0].orders]).toEqual([42, 12]);
  });

  it('gives the two shifts of the last day, compared with the same shifts of the day before, and their target leads for the charts', () => {
    const shift = (name: string, leads: number, target: number, sold: number): StatisticsDay['shifts'][number] => ({ shift: name, leads, target, sold, sources: [{ source: 'Instagram 1', leads: leads - 1, target, orders: sold }] });
    const withShifts = [
      { ...day('2026-12-20', 100, 50, 10), shifts: [shift('1', 60, 30, 6), shift('2', 35, 15, 3)] },
      { ...day('2026-12-21', 300, 100, 12), shifts: [shift('1', 200, 50, 5), shift('2', 90, 40, 6)] },
    ];
    const summary = summarizeSales({ days: withShifts, now: NOW });

    expect(summary).toMatchObject({
      shift_1: { leads: 200, target: 50, sold: 5, conversion: 10 },
      previous_shift_1: { sold: 6 },
      shift_2: { leads: 90, target: 40, sold: 6, conversion: 15 },
      previous_shift_2: { sold: 3 },
      days: [{ shift_1_target: 30, shift_2_target: 15 }, { shift_1_target: 50, shift_2_target: 40, shift_1_sold: 5, shift_2_sold: 6, shift_1_conversion: 10, shift_2_conversion: 15 }],
      by_source: { shift_1: [{ source: 'Instagram 1', leads: 199, orders: 5 }], shift_2: [{ source: 'Instagram 1', leads: 89, orders: 6 }] },
    });
    expect(summary).toHaveProperty('by_source_days.0.days.1', expect.objectContaining({ shift_1_target: 50, shift_2_target: 40 }));
  });

  it('carries both Instagram accounts on to the end of the month, Facebook left out', () => {
    const mixed = { ...day('2026-12-21', 300, 100, 12), sources: [{ source: 'Instagram 1', leads: 200, target: 60, orders: 6 }, { source: 'Instagram 2', leads: 50, target: 24, orders: 4 }, { source: 'FB 1', leads: 50, target: 16, orders: 2 }] };
    const summary = summarizeSales({ days: [day('2026-11-05', 100, 50, 5), mixed], now: NOW });

    expect(summary).toHaveProperty('instagram_pace.target', { so_far: 84, same_days_before: 50, per_day: 4, forecast: 129, previous_full: 50 });
    expect(summary).toHaveProperty('instagram_pace.conversion', { so_far: 11.9, same_days_before: 10, per_day: null, forecast: 11.9, previous_full: 10 });
  });

  it('takes the last filled day while yesterday is still empty in the sheet', () => {
    const summary = summarizeSales({ days: [...days.slice(0, 4), day('2026-12-21', 0, 0, 0)], now: NOW }) as Summary;
    expect(summary.windows.day).toEqual(['2026-12-20', '2026-12-20']);
  });
});
