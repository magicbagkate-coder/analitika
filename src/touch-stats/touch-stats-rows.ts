import { formatKyivDateKey, formatKyivDayMonth, getKyivHourMinute } from '../kyiv-time';
import { NEW_BOT_STATUS, SECOND_TOUCH_START_HOUR } from '../touch/touch.constants';
import {
  ATTRIBUTION_DAYS,
  DAY_CLOSED_LABEL,
  DAY_MS,
  DAY_OPEN_LABEL,
  TOTAL_ROW_LABEL,
  TOUCH_STATS_HEADER,
  WEEK_HEADER_LABEL,
  WEEK_START_WEEKDAY,
} from './touch-stats.constants';

export type SheetCell = string | number;

export type StatsTouch = { touchedAt: Date; sourceStatus: string; repliedAt: Date | null; orderedAt: Date | null };

type GroupedRowsParams = { touches: StatsTouch[]; now: Date; firstHeader: string; groupKey: (touch: StatsTouch) => string; groupLabel: (key: string) => string };

function percent(part: number, total: number): string {
  return total === 0 ? '' : `${Math.round((part / total) * 100)}%`;
}

function countRow(touches: StatsTouch[]): SheetCell[] {
  const ordered = touches.filter((touch) => touch.orderedAt);
  const replied = touches.filter((touch) => touch.repliedAt).length;
  // "Same day" is judged by the client's first answer to the touch, not by the receipt that may come later.
  const sameDay = ordered.filter((touch) => touch.repliedAt && formatKyivDateKey(touch.repliedAt) === formatKyivDateKey(touch.touchedAt)).length;
  const firstShift = touches.filter((touch) => getKyivHourMinute(touch.touchedAt).hour < SECOND_TOUCH_START_HOUR).length;
  const newBot = touches.filter((touch) => touch.sourceStatus === NEW_BOT_STATUS);
  const newBotOrders = newBot.filter((touch) => touch.orderedAt).length;
  const newBotReplied = newBot.filter((touch) => touch.repliedAt).length;
  const productChoice = touches.filter((touch) => touch.sourceStatus !== NEW_BOT_STATUS);
  const productChoiceOrders = productChoice.filter((touch) => touch.orderedAt).length;
  const productChoiceReplied = productChoice.filter((touch) => touch.repliedAt).length;
  return [
    touches.length,
    firstShift,
    touches.length - firstShift,
    replied,
    ordered.length,
    percent(replied, touches.length),
    percent(ordered.length, touches.length),
    sameDay,
    ordered.length - sameDay,
    productChoice.length,
    productChoiceOrders,
    productChoiceReplied,
    percent(productChoiceReplied, productChoice.length),
    percent(productChoiceOrders, productChoice.length),
    newBot.length,
    newBotOrders,
    newBotReplied,
    percent(newBotReplied, newBot.length),
    percent(newBotOrders, newBot.length),
  ];
}

/** "итог" once the window of the group's last touch has closed, "считается до 09.12" before that. */
function groupStatus(params: { touches: StatsTouch[]; now: Date }): string {
  const lastTouchMs = Math.max(...params.touches.map((touch) => touch.touchedAt.getTime()));
  const closesAt = new Date(lastTouchMs + ATTRIBUTION_DAYS * DAY_MS);
  return params.now >= closesAt ? DAY_CLOSED_LABEL : `${DAY_OPEN_LABEL} ${formatKyivDayMonth(closesAt)}`;
}

/** "2026-11-27" → "27.11.2026". */
function formatDateKey(dateKey: string): string {
  const [year, month, day] = dateKey.split('-');
  return `${day}.${month}.${year}`;
}

/** The Kyiv date key of the Tuesday that opens the touch's week (owner, 2026-12-02: weeks run Tuesday to Monday). */
function weekStartKey(touch: StatsTouch): string {
  const day = new Date(`${formatKyivDateKey(touch.touchedAt)}T00:00:00Z`);
  const daysBack = (day.getUTCDay() - WEEK_START_WEEKDAY + 7) % 7;
  return new Date(day.getTime() - daysBack * DAY_MS).toISOString().slice(0, 10);
}

/** "01.12–07.12.2026". */
function formatWeekLabel(startKey: string): string {
  const endKey = new Date(Date.parse(`${startKey}T00:00:00Z`) + 6 * DAY_MS).toISOString().slice(0, 10);
  return `${formatDateKey(startKey).slice(0, 5)}–${formatDateKey(endKey)}`;
}

function formatUpdatedAt(now: Date): string {
  const { hour, minute } = getKyivHourMinute(now);
  return `${formatKyivDayMonth(now)} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** The header, a total row, then one row per group, newest first. A group's numbers grow until its window closes. */
function buildGroupedRows(params: GroupedRowsParams): SheetCell[][] {
  const groups = new Map<string, StatsTouch[]>();
  params.touches.forEach((touch) => groups.set(params.groupKey(touch), [...(groups.get(params.groupKey(touch)) ?? []), touch]));
  const groupRows = [...groups.entries()]
    .sort(([first], [second]) => second.localeCompare(first))
    .map(([key, touches]) => [params.groupLabel(key), ...countRow(touches), groupStatus({ touches, now: params.now }), '']);
  const totalRow = [TOTAL_ROW_LABEL, ...countRow(params.touches), '', formatUpdatedAt(params.now)];
  return [[params.firstHeader, ...TOUCH_STATS_HEADER.slice(1)], totalRow, ...groupRows];
}

/** One row per Kyiv day of touches (owner, 2026-12-02). */
export function buildTouchStatsRows(params: { touches: StatsTouch[]; now: Date }): SheetCell[][] {
  return buildGroupedRows({ ...params, firstHeader: TOUCH_STATS_HEADER[0], groupKey: (touch) => formatKyivDateKey(touch.touchedAt), groupLabel: formatDateKey });
}

/** One row per Tuesday-to-Monday week of touches (owner, 2026-12-02: "с 1 по 7, потом с 8 по 14"). */
export function buildWeeklyStatsRows(params: { touches: StatsTouch[]; now: Date }): SheetCell[][] {
  return buildGroupedRows({ ...params, firstHeader: WEEK_HEADER_LABEL, groupKey: weekStartKey, groupLabel: formatWeekLabel });
}
