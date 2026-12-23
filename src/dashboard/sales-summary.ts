import type { ShiftTotals, SourceDay, StatisticsDay } from './parse-statistics';

import { paceOf, rateOf } from './month-pace';
import { byPeriod, chartWindow, isInside, kyivDate, monthWindows, type MonthWindows, type Window } from './periods';

type SalesTotals = { leads: number; target: number; sold: number; conversion: number | null };
type DayFigures = { leads: number; target: number; sold: number };
type SourceTotals = { source: string; leads: number; target: number; orders: number; conversion: number | null };

const INSTAGRAM_SOURCES = ['Instagram 1', 'Instagram 2'];
const pct = (part: number, total: number): number | null => (total > 0 ? Math.round((part / total) * 1000) / 10 : null);

function totals(days: DayFigures[]): SalesTotals {
  const sum = days.reduce((acc, day) => ({ leads: acc.leads + day.leads, target: acc.target + day.target, sold: acc.sold + day.sold }), { leads: 0, target: 0, sold: 0 });
  return { ...sum, conversion: pct(sum.sold, sum.target) };
}

const shiftOf = (day: StatisticsDay, shift: string): ShiftTotals | undefined => day.shifts.find((item) => item.shift === shift);

/** Target leads of the two shifts for the charts (owner, 2026-12-23: target, not all): everything, or one source; null leaves a gap. */
function shiftTargets(day: StatisticsDay, source?: string): { shift_1_target: number | null; shift_2_target: number | null } {
  const target = (shift: string): number | null => {
    const totalsOfShift = shiftOf(day, shift);
    if (!source) return totalsOfShift?.target ?? null;
    return totalsOfShift?.sources.find((item) => item.source === source)?.target ?? null;
  };
  return { shift_1_target: target('1'), shift_2_target: target('2') };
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

/** Target leads, orders and conversion of both Instagram accounts, carried on to the end of the month (owner, 2026-12-23). */
function instagramPace(params: { windows: MonthWindows; within: (window: Window) => StatisticsDay[] }): object {
  const { windows, within } = params;
  const sumIn = (window: Window, key: 'target' | 'orders'): number =>
    within(window).flatMap((day) => day.sources).filter((item) => INSTAGRAM_SOURCES.includes(item.source)).reduce((sum, item) => sum + item[key], 0);
  return {
    target: paceOf({ windows, sumIn: (window) => sumIn(window, 'target') }),
    orders: paceOf({ windows, sumIn: (window) => sumIn(window, 'orders') }),
    conversion: rateOf({ windows, rateIn: (window) => pct(sumIn(window, 'orders'), sumIn(window, 'target')) }),
  };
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
    days: charted.map((day) => ({ date: day.date, leads: day.leads, target: day.target, sold: day.sold, conversion: pct(day.sold, day.target), ...shiftTargets(day), ...shiftSales(day) })),
    // Instagram 1 and 2 day by day, each charted on its own (owner, 2026-12-15).
    by_source_days: INSTAGRAM_SOURCES.map((source) => ({ source, days: charted.map((day) => ({ date: day.date, leads: day.sources.find((item) => item.source === source)?.leads ?? 0, target: day.sources.find((item) => item.source === source)?.target ?? 0, ...shiftTargets(day, source) })) })),
    instagram_pace: instagramPace({ windows, within }),
    by_source: { month: bySource(within(windows.month)), day: bySource(within(windows.day)), shift_1: bySource(shiftsIn(windows.day, '1')), shift_2: bySource(shiftsIn(windows.day, '2')) },
  };
}
