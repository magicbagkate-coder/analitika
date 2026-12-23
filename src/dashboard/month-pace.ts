import { datesOf, isInside, shiftDate, type MonthWindows, type Window } from './periods';

/** One figure of the month: so far, against the month before, and where it ends if the days left go like the days behind. */
export type Pace = { so_far: number | null; same_days_before: number | null; per_day: number | null; forecast: number | null; previous_full: number | null };
/** The month summed up day by day, for the chart; null where a line has no point. */
export type PacePoint = { day: number; this_month: number | null; previous_month: number | null; forecast: number | null };

type SumIn = (window: Window) => number;

const fullPreviousMonth = (windows: MonthWindows): Window => [windows.previous_month[0], shiftDate(windows.month[0], -1)];

const lastDayOf = (date: string): string => new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).toISOString().slice(0, 10);

const isWeekend = (date: string): boolean => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());

const averageOf = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * What a day still ahead should bring. Working days and weekends are averaged apart: 1С writes almost no Instagram sales on a
 * weekend, so one average for all days would shift the forecast. A month with no such day yet falls back to all its days.
 */
function expectedDay(params: { windows: MonthWindows; sumIn: SumIn }): (date: string) => number {
  const passed = datesOf(params.windows.month).map((date) => ({ weekend: isWeekend(date), value: params.sumIn([date, date]) }));
  const averageFor = (weekend: boolean): number => {
    const alike = passed.filter((day) => day.weekend === weekend);
    return averageOf((alike.length ? alike : passed).map((day) => day.value));
  };
  const [workday, weekend] = [averageFor(false), averageFor(true)];
  return (date) => (isWeekend(date) ? weekend : workday);
}

/** Running totals of this month and the month before, and the forecast going on from the last finished day. */
export function pacePoints(params: { windows: MonthWindows; sumIn: SumIn }): PacePoint[] {
  const { windows, sumIn } = params;
  const [start, end] = windows.month;
  const month: Window = [start, lastDayOf(start)];
  const previous = fullPreviousMonth(windows);
  const expected = expectedDay(params);
  const soFar = sumIn(windows.month);
  const ahead = (date: string): number => (date === end ? 0 : datesOf([shiftDate(end, 1), date]).reduce((sum, item) => sum + expected(item), 0));
  return Array.from({ length: Math.max(datesOf(month).length, datesOf(previous).length) }, (_, index): PacePoint => {
    const [date, before] = [shiftDate(start, index), shiftDate(previous[0], index)];
    return {
      day: index + 1,
      this_month: isInside(date, windows.month) ? sumIn([start, date]) : null,
      previous_month: isInside(before, previous) ? sumIn([previous[0], before]) : null,
      forecast: date >= end && isInside(date, month) ? Math.round(soFar + ahead(date)) : null,
    };
  });
}

/** Money, leads, orders: figures that add up (owner, 2026-12-23: «просчитать динамику, если мы будем так же двигаться»). */
export function paceOf(params: { windows: MonthWindows; sumIn: SumIn }): Pace {
  const { windows, sumIn } = params;
  const soFar = sumIn(windows.month);
  const forecasts = pacePoints(params).flatMap((point) => point.forecast ?? []);
  return {
    so_far: soFar,
    same_days_before: sumIn(windows.previous_month),
    per_day: Math.round(soFar / datesOf(windows.month).length),
    forecast: forecasts[forecasts.length - 1] ?? soFar,
    previous_full: sumIn(fullPreviousMonth(windows)),
  };
}

/** Shares (margin, conversion): at the same pace they stay what they are now. */
export function rateOf(params: { windows: MonthWindows; rateIn: (window: Window) => number | null }): Pace {
  const { windows, rateIn } = params;
  const soFar = rateIn(windows.month);
  return { so_far: soFar, same_days_before: rateIn(windows.previous_month), per_day: null, forecast: soFar, previous_full: rateIn(fullPreviousMonth(windows)) };
}
