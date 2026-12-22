import type { SmmOrder } from './parse-marketing';

import { byPeriod, chartWindow, datesOf, isInside, monthWindows, ownerWeeks, yesterdayOf, type Window } from './periods';

const UNMARKED = 'СММ не отмечена';
const MAX_WEEKS = 8;
const SETTLED_ORDERS = 5;

/**
 * Orders per SMM for the month and for yesterday (owner, 2026-12-15: only the SMMs; 2026-12-22: the month instead of 7 days),
 * and two charts with one line per Reels maker: by the owner's weeks (Tuesday to Monday) and by day. The month before is compared only when the
 * sheet covers it from the start; a week the sheet does not cover from its start is left out.
 */
export function summarizeSmm(params: { orders: SmmOrder[]; reels: string[]; now: Date }): object {
  const end = yesterdayOf(params.now);
  const windows = monthWindows(end);
  const orders = params.orders.filter((order) => order.smm !== UNMARKED);
  const firstDate = firstSettledDate(params.orders) ?? end;
  const reelsTo = params.reels.filter((date) => date <= end).sort().pop() ?? null;
  const comparable = windows.previous_month[0] >= firstDate;
  const weeks = ownerWeeks(end, MAX_WEEKS).filter((window) => window[0] >= firstDate);
  const days = datesOf(chartWindow(end)).filter((date) => date >= firstDate);
  const shown = [windows.month, windows.previous_day, ...(comparable ? [windows.previous_month] : []), ...weeks, ...(days.length ? [[days[0], end] as Window] : [])];
  const names = [...new Set(orders.filter((order) => shown.some((window) => isInside(order.date, window))).map((order) => order.smm))];
  const count = (smm: string, window: Window): number => orders.filter((order) => order.smm === smm && isInside(order.date, window)).length;
  const rows = names
    .map((smm) => {
      const counts = byPeriod(windows, (window) => count(smm, window));
      return { smm, ...counts, previous_month: comparable ? counts.previous_month : null };
    })
    .sort((a, b) => b.month - a.month);
  return {
    windows,
    orders_from: firstDate,
    comparable,
    rows,
    weeks: weeks.map((window) => ({ from: window[0], to: window[1], orders: names.map((smm) => ({ smm, count: count(smm, window) })) })),
    days: days.map((date) => ({ date, orders: names.map((smm) => ({ smm, count: count(smm, [date, date]) })) })),
    // The dates are written days later: a day after the last one is not known yet, not zero.
    reels_to: reelsTo,
    reels: byPeriod(windows, (window) => (reelsTo && window[0] <= reelsTo ? params.reels.filter((date) => isInside(date, window)).length : null)),
  };
}

/** The day the sheet began to be kept: the first with several orders, so one mistyped date («17.10» for «17.12») does not move it months back. */
function firstSettledDate(orders: SmmOrder[]): string | null {
  const counts = new Map<string, number>();
  orders.forEach((order) => counts.set(order.date, (counts.get(order.date) ?? 0) + 1));
  return [...counts].filter(([, count]) => count >= SETTLED_ORDERS).map(([date]) => date).sort()[0] ?? null;
}
