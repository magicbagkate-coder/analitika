import type { ShiftTotals, SourceDay, StatisticsDay } from './parse-statistics';

import { byPeriod, chartWindow, isInside, kyivDate, monthWindows, type Window } from './periods';

type SalesTotals = { leads: number; target: number; sold: number; conversion: number | null };
type DayFigures = { leads: number; target: number; sold: number };
type SourceTotals = { source: string; leads: number; target: number; orders: number; conversion: number | null };

const CHARTED_SOURCES = ['Instagram 1', 'Instagram 2'];
const pct = (part: number, total: number): number | null => (total > 0 ? Math.round((part / total) * 1000) / 10 : null);

function totals(days: DayFigures[]): SalesTotals {
  const sum = days.reduce((acc, day) => ({ leads: acc.leads + day.leads, target: acc.target + day.target, sold: acc.sold + day.sold }), { leads: 0, target: 0, sold: 0 });
  return { ...sum, conversion: pct(sum.sold, sum.target) };
}

const shiftOf = (day: StatisticsDay, shift: string): ShiftTotals | undefined => day.shifts.find((item) => item.shift === shift);

/** Leads of the first and the second shift for the charts: everything, or one source; null leaves a gap in the line. */
function shiftLeads(day: StatisticsDay, source?: string): { shift_1: number | null; shift_2: number | null } {
  const leads = (shift: string): number | null => {
    const totalsOfShift = shiftOf(day, shift);
    if (!source) return totalsOfShift?.leads ?? null;
    return totalsOfShift?.sources.find((item) => item.source === source)?.leads ?? null;
  };
  return { shift_1: leads('1'), shift_2: leads('2') };
}

/** Orders and conversion of the two shifts for the daily charts (owner, 2026-12-23: «везде смены»). */
function shiftSales(day: StatisticsDay): { shift_1_sold: number | null; shift_2_sold: number | null; shift_1_conversion: number | null; shift_2_conversion: number | null } {
  const [first, second] = [shiftOf(day, '1'), shiftOf(day, '2')];
  return {
    shift_1_sold: first?.sold ?? null,
    shift_2_sold: second?.sold ?? null,
    shift_1_conversion: first ? pct(first.sold, first.target) : null,
    shift_2_conversion: second ? pct(second.sold, second.target) : null,
  };
}

function bySource(days: Array<{ sources: SourceDay[] }>): SourceTotals[] {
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
  const shiftsIn = (window: Window, shift: string): ShiftTotals[] => within(window).flatMap((day) => shiftOf(day, shift) ?? []);
  const ofShift = (window: Window, shift: string): SalesTotals => totals(shiftsIn(window, shift));
  const charted = within(chartWindow(end));
  return {
    windows,
    ...byPeriod(windows, (window) => totals(within(window))),
    // Each shift of the last day against the same shift of the day before (owner, 2026-12-23).
    shift_1: ofShift(windows.day, '1'),
    previous_shift_1: ofShift(windows.previous_day, '1'),
    shift_2: ofShift(windows.day, '2'),
    previous_shift_2: ofShift(windows.previous_day, '2'),
    days: charted.map((day) => ({ date: day.date, leads: day.leads, target: day.target, sold: day.sold, conversion: pct(day.sold, day.target), ...shiftLeads(day), ...shiftSales(day) })),
    // Instagram 1 and 2 day by day, each charted on its own (owner, 2026-12-15).
    by_source_days: CHARTED_SOURCES.map((source) => ({ source, days: charted.map((day) => ({ date: day.date, leads: day.sources.find((item) => item.source === source)?.leads ?? 0, target: day.sources.find((item) => item.source === source)?.target ?? 0, ...shiftLeads(day, source) })) })),
    by_source: { month: bySource(within(windows.month)), day: bySource(within(windows.day)), shift_1: bySource(shiftsIn(windows.day, '1')), shift_2: bySource(shiftsIn(windows.day, '2')) },
  };
}
