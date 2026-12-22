import type { StatisticsDay } from './parse-statistics';

import { byPeriod, chartWindow, isInside, kyivDate, monthWindows, type Window } from './periods';

type SalesTotals = { leads: number; target: number; sold: number; conversion: number | null };
type SourceTotals = { source: string; leads: number; target: number; orders: number; conversion: number | null };

const CHARTED_SOURCES = ['Instagram 1', 'Instagram 2'];
const pct = (part: number, total: number): number | null => (total > 0 ? Math.round((part / total) * 1000) / 10 : null);

function totals(days: StatisticsDay[]): SalesTotals {
  const sum = days.reduce((acc, day) => ({ leads: acc.leads + day.leads, target: acc.target + day.target, sold: acc.sold + day.sold }), { leads: 0, target: 0, sold: 0 });
  return { ...sum, conversion: pct(sum.sold, sum.target) };
}

function bySource(days: StatisticsDay[]): SourceTotals[] {
  const sums = new Map<string, { leads: number; target: number; orders: number }>();
  days.forEach((day) => day.sources.forEach((source) => {
    const sum = sums.get(source.source) ?? { leads: 0, target: 0, orders: 0 };
    sums.set(source.source, { leads: sum.leads + source.leads, target: sum.target + source.target, orders: sum.orders + source.orders });
  }));
  return [...sums.entries()].map(([source, sum]) => ({ source, ...sum, conversion: pct(sum.orders, sum.target || sum.leads) })).filter((row) => row.leads > 0 || row.orders > 0);
}

/** Leads, orders and conversion of «Статистика» for the month and the last filled day, by day and by source. */
export function summarizeSales(params: { days: StatisticsDay[]; now: Date }): object {
  // Today's row is still being filled in (zeros until the evening), and so may be yesterday's in the morning.
  const days = params.days.filter((day) => day.date < kyivDate(params.now) && day.leads > 0);
  const end = days.map((day) => day.date).sort().pop();
  if (!end) return { error: 'в «Статистике» нет заполненных дней' };
  const windows = monthWindows(end);
  const within = (window: Window): StatisticsDay[] => days.filter((day) => isInside(day.date, window));
  const charted = within(chartWindow(end));
  return {
    windows,
    ...byPeriod(windows, (window) => totals(within(window))),
    days: charted.map((day) => ({ date: day.date, leads: day.leads, target: day.target, sold: day.sold, conversion: pct(day.sold, day.target) })),
    // Instagram 1 and 2 day by day, each charted on its own (owner, 2026-12-15).
    by_source_days: CHARTED_SOURCES.map((source) => ({ source, days: charted.map((day) => ({ date: day.date, leads: day.sources.find((item) => item.source === source)?.leads ?? 0, target: day.sources.find((item) => item.source === source)?.target ?? 0 })) })),
    by_source: { month: bySource(within(windows.month)), day: bySource(within(windows.day)) },
  };
}
