import type { SmmOrder } from './parse-marketing';

import { weekWindows } from './marketing-summary';

const DAY_MS = 86_400_000;
const UNMARKED = 'СММ не отмечена';
const MAX_WEEKS = 8;

type Window = [string, string];

const inside = (date: string, window: Window): boolean => date >= window[0] && date <= window[1];
const shift = (iso: string, days: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/**
 * Orders per SMM by 7-day windows ending yesterday (owner, 2026-12-15: only the SMMs, this week against the last, and a
 * chart with one line per Reels maker). A window the sheet does not fully cover yet is left out, so the first
 * comparison is not a half week against a full one.
 */
export function summarizeSmmWeeks(params: { orders: SmmOrder[]; reels: string[]; now: Date }): object {
  const { current, previous } = weekWindows(params.now);
  const orders = params.orders.filter((order) => order.smm !== UNMARKED);
  const firstDate = params.orders.map((order) => order.date).sort()[0] ?? current[1];
  const windows = Array.from({ length: MAX_WEEKS }, (_, back): Window => [shift(current[0], -7 * back), shift(current[1], -7 * back)])
    .filter((window) => window[0] >= firstDate)
    .reverse();
  const covered = (window: Window): boolean => window[0] >= firstDate;
  const names = [...new Set(orders.filter((order) => windows.some((window) => inside(order.date, window))).map((order) => order.smm))];
  const count = (smm: string, window: Window): number => orders.filter((order) => order.smm === smm && inside(order.date, window)).length;
  const rows = names
    .map((smm) => ({ smm, this_week: count(smm, current), last_week: covered(previous) ? count(smm, previous) : null }))
    .sort((a, b) => b.this_week - a.this_week);
  return {
    window: current,
    compare_from: covered(previous) ? null : shift(firstDate, 14),
    rows,
    weeks: windows.map((window) => ({ from: window[0], to: window[1], orders: names.map((smm) => ({ smm, count: count(smm, window) })) })),
    reels_this_week: params.reels.filter((date) => inside(date, current)).length,
    reels_last_week: params.reels.filter((date) => inside(date, previous)).length,
  };
}
