import { getKyivHourMinute, kyivWallTimeToUtc, startOfKyivDayUtc } from '../kyiv-time';
import { CLOSING_CUTOFF_HOUR, SECOND_TOUCH_START_HOUR, TOUCH_TAG_FIRST, TOUCH_TAG_SECOND } from './touch.constants';

const HALF_DAY_MS = 12 * 60 * 60 * 1000;

/** Kyiv hours: from startHour up to (not including) endHour. */
export type TouchWindow = { startHour: number; endHour: number };

export function isInsideTouchWindow(params: { now: Date; window: TouchWindow }): boolean {
  const { hour } = getKyivHourMinute(params.now);
  return hour >= params.window.startHour && hour < params.window.endHour;
}

/** The statistics tag of a touch made at `now`: before 16:00 Kyiv time the first, from 16:00 the second. */
export function getTouchTag(now: Date): string {
  return getKyivHourMinute(now).hour < SECOND_TOUCH_START_HOUR ? TOUCH_TAG_FIRST : TOUCH_TAG_SECOND;
}

/** 22:00 Kyiv time of the day before `now`'s Kyiv day — the morning pass closes everything older than this. */
export function getClosingCutoff(now: Date): Date {
  const todayStart = startOfKyivDayUtc(now);
  const yesterdayStart = startOfKyivDayUtc(new Date(todayStart.getTime() - HALF_DAY_MS));
  return kyivWallTimeToUtc({ dayStartUtc: yesterdayStart, hour: CLOSING_CUTOFF_HOUR, minute: 0 });
}
