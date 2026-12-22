import type { ReturnCase } from './parse-returns';

import type { ProductPhoto } from './pick-product-photo';
import { byPeriod, isInside, monthWindows, ownerWeeks, yesterdayOf, type Window } from './periods';

const WEEKS = 8;
const LOST = ['Отказ', 'Возврат'];

const countBy = (items: ReturnCase[], kind: string): number => items.filter((item) => item.kind === kind).length;
const lostSum = (items: ReturnCase[]): number => items.filter((item) => LOST.includes(item.kind)).reduce((total, item) => total + (item.price ?? 0), 0);

function periodTotals(items: ReturnCase[], orders: number | null): object {
  const lost = items.filter((item) => LOST.includes(item.kind)).length;
  return { refusals: countBy(items, 'Отказ'), returns: countBy(items, 'Возврат'), exchanges: countBy(items, 'Обмен'), lost_sum: lostSum(items), orders, lost_rate: orders ? Math.round((lost / orders) * 1000) / 10 : null };
}

const mostCommon = (values: string[]): string => {
  const counts = new Map<string, number>();
  values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
};

/**
 * Refusals, returns and exchanges from the service manager's sheet (owner, 2026-12-16; by month since 2026-12-22): the month
 * and yesterday by the date of the request, the share of orders lost (refusals + returns against «Статистика» orders), and
 * the month's reasons, models and managers; plus 8 weeks, Tuesday to Monday, for the chart (the sheet is filled fully only since late October).
 */
export function summarizeReturns(params: { cases: ReturnCase[]; now: Date; ordersIn: (window: Window) => number | null; photoOf: (item: { article: string }) => ProductPhoto | null }): object {
  const windows = monthWindows(yesterdayOf(params.now));
  const within = (window: Window): ReturnCase[] => params.cases.filter((item) => isInside(item.date, window));
  const recent = within(windows.month);
  const models = new Map<string, ReturnCase[]>();
  recent.forEach((item) => item.models.forEach((model) => models.set(model, [...(models.get(model) ?? []), item])));
  const managers = [...new Set(recent.map((item) => item.manager))];
  const groups = [...new Set(recent.map((item) => item.group))];
  return {
    windows,
    ...byPeriod(windows, (window) => periodTotals(within(window), params.ordersIn(window))),
    reasons: groups.map((group) => ({ group, count: recent.filter((item) => item.group === group).length })).sort((a, b) => b.count - a.count),
    total: recent.length,
    models: [...models.entries()]
      .map(([model, items]) => ({ model, lost: items.filter((item) => LOST.includes(item.kind)).length, exchanges: countBy(items, 'Обмен'), reason: mostCommon(items.map((item) => item.group)) }))
      .filter((row) => row.lost + row.exchanges >= 2)
      .sort((a, b) => b.lost + b.exchanges - (a.lost + a.exchanges))
      .slice(0, 12)
      .map((row) => ({ ...row, ...params.photoOf({ article: row.model }) })),
    managers: managers
      .map((manager) => { const mine = recent.filter((item) => item.manager === manager); return { manager, refusals: countBy(mine, 'Отказ'), returns: countBy(mine, 'Возврат'), exchanges: countBy(mine, 'Обмен'), lost_sum: lostSum(mine) }; })
      .sort((a, b) => b.refusals + b.returns + b.exchanges - (a.refusals + a.returns + a.exchanges)),
    weeks: ownerWeeks(windows.day[1], WEEKS).map(([from, to]) => {
      const items = within([from, to]);
      return { from, to, refusals: countBy(items, 'Отказ'), returns: countBy(items, 'Возврат'), exchanges: countBy(items, 'Обмен') };
    }),
  };
}
