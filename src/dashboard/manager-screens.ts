import { toIsoDate } from './parse-statistics';

/** One shift of a daily shift report screenshot, facts only (owner, 2026-12-15: «план не надо, только факт»). */
export type ShiftDay = { date: string; shift: string; manager: string; revenue: number | null; orders: number | null; avgCheck: number | null; conversion: number | null; leads: number | null; upsells: number | null };

const SHIFT_LABEL = /^Смена\s*(\d+)\s*\(([^)]+)\)/i;
const FACTS: Array<{ key: 'revenue' | 'orders' | 'avgCheck' | 'conversion' | 'leads' | 'upsells'; metric: RegExp }> = [
  { key: 'revenue', metric: /^Выручка.*\(Факт\)/i },
  { key: 'orders', metric: /^Зака.*\(Факт\)/i },
  { key: 'avgCheck', metric: /^Средний чек/i },
  { key: 'conversion', metric: /^Конверсия ПЛАН \(Факт\)/i },
  { key: 'leads', metric: /^Лиды целевые/i },
  { key: 'upsells', metric: /^Доп продажи \(Факт\)/i },
];

type ScreenRow = string[];
const byImage = (rows: ScreenRow[]): Map<string, ScreenRow[]> => rows.reduce((groups, row) => groups.set(row[7], [...(groups.get(row[7]) ?? []), row]), new Map<string, ScreenRow[]>());
const isShiftReport = (rows: ScreenRow[]): boolean => rows.some((row) => SHIFT_LABEL.test(row[3] ?? ''));

/**
 * The «Динамика менеджеров» tab holds two kinds of screenshots: the monthly money table per manager and the daily shift
 * reports («Смена 1 (Оля)»). Money: the latest such screenshot. Shifts: every day, the latest screenshot of that day winning.
 */
export function splitManagerScreens(params: { rows: ScreenRow[]; today: Date }): { money: object; shifts: ShiftDay[] } {
  const groups = [...byImage(params.rows).values()];
  const money = groups.filter((group) => !isShiftReport(group)).pop() ?? [];
  const latestPerDay = new Map<string, ScreenRow[]>();
  groups.filter(isShiftReport).forEach((group) => latestPerDay.set(group[0][1], group));
  const shifts = [...latestPerDay.values()].flatMap((group) => toShifts({ group, today: params.today })).sort((a, b) => (a.date === b.date ? a.shift.localeCompare(b.shift) : a.date.localeCompare(b.date)));
  return { money: { period: money[0]?.[1] ?? null, received: money[0]?.[0] ?? null, rows: money.map((row) => ({ manager: row[3], metric: row[4], value: row[5] })) }, shifts };
}

function toShifts(params: { group: ScreenRow[]; today: Date }): ShiftDay[] {
  const date = toIsoDate(params.group[0][1] ?? '', params.today);
  if (!date) return [];
  const labels = [...new Set(params.group.map((row) => row[3]).filter((label) => SHIFT_LABEL.test(label ?? '')))];
  return labels.map((label) => {
    const [, shift, manager] = SHIFT_LABEL.exec(label) ?? [];
    const rows = params.group.filter((row) => row[3] === label);
    const fact = (metric: RegExp): number | null => {
      const cell = rows.find((row) => metric.test(row[4] ?? ''))?.[6] ?? '';
      return cell === '' ? null : Number(cell);
    };
    const values = Object.fromEntries(FACTS.map((item) => [item.key, fact(item.metric)]));
    return { date, shift, manager: manager.trim(), revenue: values.revenue, orders: values.orders, avgCheck: values.avgCheck, conversion: values.conversion, leads: values.leads, upsells: values.upsells };
  });
}
