import type { ReturnCase } from './parse-returns';
import { weekWindows } from './marketing-summary';

const DAY_MS = 86_400_000;
const LONG_DAYS = 28;
const WEEKS = 8;
const LOST = ['Отказ', 'Возврат'];

type Window = [string, string];

const shift = (date: string, days: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const inside = (item: ReturnCase, window: Window): boolean => item.date >= window[0] && item.date <= window[1];
const countBy = (items: ReturnCase[], kind: string): number => items.filter((item) => item.kind === kind).length;
const lostSum = (items: ReturnCase[]): number => items.filter((item) => LOST.includes(item.kind)).reduce((total, item) => total + (item.price ?? 0), 0);

function weekTotals(items: ReturnCase[], orders: number | null): object {
  const lost = items.filter((item) => LOST.includes(item.kind)).length;
  return { refusals: countBy(items, 'Отказ'), returns: countBy(items, 'Возврат'), exchanges: countBy(items, 'Обмен'), lost_sum: lostSum(items), orders, lost_rate: orders ? Math.round((lost / orders) * 1000) / 10 : null };
}

const mostCommon = (values: string[]): string => {
  const counts = new Map<string, number>();
  values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
};

/**
 * Refusals, returns and exchanges from the service manager's sheet (owner, 2026-12-16): the last 7 days against the 7
 * before (by the date of the request), the share of orders lost (refusals + returns against «Статистика» orders), and
 * over the last 4 weeks the reasons, the models and the managers; plus 8 weeks for the chart (the sheet is filled fully only since late October).
 */
export function summarizeReturns(params: { cases: ReturnCase[]; now: Date; orders: { current: number | null; previous: number | null } }): object {
  const { current, previous } = weekWindows(params.now);
  const long: Window = [shift(current[1], -(LONG_DAYS - 1)), current[1]];
  const recent = params.cases.filter((item) => inside(item, long));
  const models = new Map<string, ReturnCase[]>();
  recent.forEach((item) => item.models.forEach((model) => models.set(model, [...(models.get(model) ?? []), item])));
  const managers = [...new Set(recent.map((item) => item.manager))];
  const groups = [...new Set(recent.map((item) => item.group))];
  return {
    window: current,
    long_window: long,
    this_week: weekTotals(params.cases.filter((item) => inside(item, current)), params.orders.current),
    last_week: weekTotals(params.cases.filter((item) => inside(item, previous)), params.orders.previous),
    reasons: groups.map((group) => ({ group, count: recent.filter((item) => item.group === group).length })).sort((a, b) => b.count - a.count),
    total_long: recent.length,
    models: [...models.entries()]
      .map(([model, items]) => ({ model, lost: items.filter((item) => LOST.includes(item.kind)).length, exchanges: countBy(items, 'Обмен'), reason: mostCommon(items.map((item) => item.group)) }))
      .filter((row) => row.lost + row.exchanges >= 2)
      .sort((a, b) => b.lost + b.exchanges - (a.lost + a.exchanges))
      .slice(0, 12),
    managers: managers
      .map((manager) => { const mine = recent.filter((item) => item.manager === manager); return { manager, refusals: countBy(mine, 'Отказ'), returns: countBy(mine, 'Возврат'), exchanges: countBy(mine, 'Обмен'), lost_sum: lostSum(mine) }; })
      .sort((a, b) => b.refusals + b.returns + b.exchanges - (a.refusals + a.returns + a.exchanges)),
    weeks: Array.from({ length: WEEKS }, (_, index) => {
      const to = shift(current[1], -7 * (WEEKS - 1 - index));
      const week: Window = [shift(to, -6), to];
      const items = params.cases.filter((item) => inside(item, week));
      return { from: week[0], to: week[1], refusals: countBy(items, 'Отказ'), returns: countBy(items, 'Возврат'), exchanges: countBy(items, 'Обмен') };
    }),
  };
}
