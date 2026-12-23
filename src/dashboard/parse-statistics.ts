/** One source's numbers for a day, as the «Статистика» sheet writes them. */
export type SourceDay = { source: string; leads: number; target: number; orders: number };
export type ShiftTotals = { shift: string; leads: number; target: number; sold: number; sources: SourceDay[] };
export type StatisticsDay = { date: string; leads: number; target: number; sold: number; live: number; exchanges: number; sources: SourceDay[]; shifts: ShiftTotals[] };

/** Column groups of the «октябрь» tab (agent magicbag-stats, read 2026-12-15): first column of each source's block. */
const SOURCES: Array<{ name: string; at: number; width: 3 | 5 }> = [
  { name: 'Instagram 1', at: 2, width: 5 },
  { name: 'FB 1', at: 7, width: 5 },
  { name: 'TikTok', at: 12, width: 5 },
  { name: 'Instagram 2', at: 17, width: 5 },
  { name: 'FB 2', at: 22, width: 5 },
  { name: 'Telegram', at: 27, width: 3 },
  { name: 'Viber', at: 30, width: 3 },
  // «Прямой эфир (лиды)» / «(заказы)»: the same leads + orders layout as Telegram (owner, 2026-12-22).
  { name: 'Прямой эфир', at: 33, width: 3 },
];
const LIVE_ORDERS = 34;
const EXCHANGES = 35;
const TOTAL_LEADS = 36;
const TOTAL_TARGET = 37;
const TOTAL_SOLD = 38;
const SHIFTS = ['1', '2'];

const toInt = (cell: string | undefined): number => {
  const value = Number(String(cell ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(value) ? value : 0;
};

/** «14/12» → «2026-12-14»: the sheet has no year, so a month after the current one belongs to last year. */
export function toIsoDate(cell: string, today: Date): string | null {
  const match = /^(\d{1,2})[./](\d{1,2})$/.exec(cell.trim());
  if (!match) return null;
  const month = Number(match[2]);
  const year = today.getUTCMonth() + 1 < month ? today.getUTCFullYear() - 1 : today.getUTCFullYear();
  return `${year}-${String(month).padStart(2, '0')}-${String(Number(match[1])).padStart(2, '0')}`;
}

const readTotals = (row: string[]): { leads: number; target: number; sold: number; sources: SourceDay[] } => ({
  leads: toInt(row[TOTAL_LEADS]),
  target: toInt(row[TOTAL_TARGET]),
  sold: toInt(row[TOTAL_SOLD]),
  sources: SOURCES.map((source) => ({ source: source.name, leads: toInt(row[source.at]), target: source.width === 5 ? toInt(row[source.at + 1]) : 0, orders: toInt(row[source.at + (source.width === 5 ? 2 : 1)]) })),
});

/**
 * Three rows per date: shift 1 carries the date, then shift 2, then «День» with the day's totals. The sheet counts the day on its
 * own, so it is not the sum of the two shifts (2026-12-21: 48 + 31 orders in the shifts, 87 in the day).
 */
export function parseStatistics(params: { rows: string[][]; today: Date }): StatisticsDay[] {
  const days: StatisticsDay[] = [];
  let current: string | null = null;
  let shifts: ShiftTotals[] = [];
  for (const row of params.rows.slice(2)) {
    const date = toIsoDate(row[0] ?? '', params.today);
    if (date) [current, shifts] = [date, []];
    const label = (row[1] ?? '').trim();
    if (SHIFTS.includes(label)) shifts.push({ shift: label, ...readTotals(row) });
    if (label !== 'День' || !current) continue;
    days.push({ date: current, ...readTotals(row), live: toInt(row[LIVE_ORDERS]), exchanges: toInt(row[EXCHANGES]), shifts });
  }
  return days;
}
