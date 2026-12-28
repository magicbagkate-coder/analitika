import { formatKyivDateKey, getKyivHourMinute } from '../kyiv-time';

const KYIV_TIME_ZONE = 'Europe/Kyiv';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Paid before noon: sent the same day; later: the next working day; nothing is sent at the weekend (owner, 2026-12-28). */
const SAME_DAY_UNTIL_HOUR = 12;
/** No dispatch on New Year's Eve and New Year's Day (owner, 2026-12-28). */
const HOLIDAYS = ['2026-12-31', '2027-01-01'];
const MAX_DAYS_AHEAD = 10;
/** Further than this «у понеділок» alone may be taken for another Monday. */
const DATE_NEEDED_AFTER_DAYS = 3;
const DAY_NAMES = ['у неділю', 'у понеділок', 'у вівторок', 'у середу', 'у четвер', "у п'ятницю", 'у суботу'];

const weekdayOf = (date: Date): number => new Date(date.toLocaleDateString('sv-SE', { timeZone: KYIV_TIME_ZONE })).getUTCDay();
const isWorkingDay = (date: Date): boolean => weekdayOf(date) !== 0 && weekdayOf(date) !== 6 && !HOLIDAYS.includes(formatKyivDateKey(date));

export type DispatchPlan = { isToday: boolean; isTomorrow: boolean; sentence: string };

/** When a bag paid for now leaves the warehouse, as a ready sentence for the client. */
export function planDispatch(now: Date): DispatchPlan {
  const isToday = isWorkingDay(now) && getKyivHourMinute(now).hour < SAME_DAY_UNTIL_HOUR;
  const daysAhead = Array.from({ length: MAX_DAYS_AHEAD }, (_, index) => index + 1).find((days) => isWorkingDay(new Date(now.getTime() + days * DAY_MS))) ?? 1;
  const nextDay = new Date(now.getTime() + daysAhead * DAY_MS);
  const calendarDate = nextDay.toLocaleDateString('uk-UA', { timeZone: KYIV_TIME_ZONE, day: 'numeric', month: 'long' });
  const nextName = `${DAY_NAMES[weekdayOf(nextDay)]}${daysAhead > DATE_NEEDED_AFTER_DAYS ? `, ${calendarDate}` : ''}`;
  const next = daysAhead === 1 ? `завтра, ${nextName}` : nextName;
  const sentence = isToday
    ? `Якщо оплата буде підтверджена сьогодні до 12:00, відправимо сьогодні, а якщо пізніше — ${next} 🌸`
    : `Після підтвердження оплати відправимо ${next} 🌸`;
  return { isToday, isTomorrow: daysAhead === 1, sentence };
}

/** The fact for the model: the days are worked out by code, a model gets weekdays wrong. */
export function describeDispatch(now: Date): string {
  const plan = planDispatch(now);
  const lateToday = isWorkingDay(now) ? 'Сьогоднішні посилки вже відправили' : 'Сьогодні склад не працює';
  const today = plan.isToday ? '' : ` Просить сьогодні — "${lateToday} 🌸 ${plan.sentence}"`;
  return `ВІДПРАВКА (пораховано системою, кажи саме так, лише якщо клієнтка питає про відправку чи терміни): "${plan.sentence}"${today} У суботу, неділю, 31 грудня та 1 січня відправки немає. Доставка Новою поштою зазвичай 1-2 дні; точний день отримання НЕ обіцяй.`;
}
