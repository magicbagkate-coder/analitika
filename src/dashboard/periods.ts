/** A period of whole days, both ends included (YYYY-MM-DD). */
export type Window = [string, string];
export type MonthWindows = { month: Window; previous_month: Window; day: Window; previous_day: Window };
/** One figure or group of figures for each of the four windows. */
export type PeriodValues<T> = { month: T; previous_month: T; day: T; previous_day: T };

const DAY_MS = 86_400_000;
const MIN_CHART_DAYS = 14;

export const kyivDate = (date: Date): string => date.toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' });
export const shiftDate = (date: string, days: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
export const isInside = (date: string, window: Window): boolean => date >= window[0] && date <= window[1];
/** The last finished Kyiv day. */
export const yesterdayOf = (now: Date): string => shiftDate(kyivDate(now), -1);

/**
 * The director's periods (owner, 2026-12-22: «не последние 7 дней, а с начала месяца, и отдельно по прошедшему дню»), counted
 * back from the last finished day: the month up to it against the same days of the month before, and the day itself against
 * the day before. On the 1st the last finished day still belongs to the month that has just ended, so that whole month shows.
 */
export function monthWindows(end: string): MonthWindows {
  const monthStart = `${end.slice(0, 8)}01`;
  const lastOfPrevious = shiftDate(monthStart, -1);
  const sameDay = `${lastOfPrevious.slice(0, 8)}${end.slice(8)}`;
  const dayBefore = shiftDate(end, -1);
  return {
    month: [monthStart, end],
    previous_month: [`${lastOfPrevious.slice(0, 8)}01`, sameDay < lastOfPrevious ? sameDay : lastOfPrevious],
    day: [end, end],
    previous_day: [dayBefore, dayBefore],
  };
}

/** The same calculation for each of the four windows. */
export function byPeriod<T>(windows: MonthWindows, pick: (window: Window) => T): PeriodValues<T> {
  return { month: pick(windows.month), previous_month: pick(windows.previous_month), day: pick(windows.day), previous_day: pick(windows.previous_day) };
}

/** Days of the daily charts: from the 1st of the month, but never fewer than two weeks, so the first days of a month are not one lonely point. */
export function chartWindow(end: string): Window {
  const monthStart = `${end.slice(0, 8)}01`;
  const twoWeeks = shiftDate(end, 1 - MIN_CHART_DAYS);
  return [monthStart < twoWeeks ? monthStart : twoWeeks, end];
}

/** Every date of a window, in order. */
export function datesOf(window: Window): string[] {
  const count = Math.round((Date.parse(window[1]) - Date.parse(window[0])) / DAY_MS) + 1;
  return Array.from({ length: count }, (_, index) => shiftDate(window[0], index));
}

/** The owner's weeks, Tuesday to Monday, oldest first; the last one runs up to the given day, so it may be unfinished. */
export function ownerWeeks(end: string, count: number): Window[] {
  const sinceTuesday = (new Date(`${end}T00:00:00Z`).getUTCDay() + 5) % 7;
  const tuesday = shiftDate(end, -sinceTuesday);
  return Array.from({ length: count }, (_, index) => shiftDate(tuesday, -7 * (count - 1 - index))).map((from, index): Window => [from, index === count - 1 ? end : shiftDate(from, 6)]);
}
