/** The owner's touch-statistics spreadsheet "Касания — эффективность" (created 2026-12-02); the service account writes only here. */
export const TOUCH_STATS_SHEET_ID = '1gzdEH9YY93QImv53Py2lRVf8K9H5imiDeH5DNGBSQBY';
export const TOUCH_STATS_TAB = 'По дням';
export const TOUCH_STATS_WEEK_TAB = 'По неделям';

/** Weeks run Tuesday to Monday (owner, 2026-12-02); JS weekday numbering, 0 = Sunday. */
export const WEEK_START_WEEKDAY = 2;
export const WEEK_HEADER_LABEL = 'Неделя (вт–пн)';

/**
 * Kyiv times of the refresh (see schedule.md): 06:00 — after the night report's budget, before the 08:00 morning pass;
 * 15:30 — fresh numbers for the 15:45 report (owner, 2026-12-02). A refresh still checking chats at 15:45 stops for the report.
 */
export const TOUCH_STATS_TIMES = ['06:00', '15:30'];

/** A reply or an order counts for a touch if it comes within this many days of it (owner, 2026-12-02: "за неделю"). */
export const ATTRIBUTION_DAYS = 7;
export const DAY_MS = 24 * 60 * 60 * 1000;

/** The bot's own touch messages land around the touch time; nothing that close to it is the client's answer. */
export const TOUCH_ECHO_MS = 2 * 60 * 1000;

/** What a manager's payment-details message looks like: the word, an IBAN or a card number (owner, 2026-12-03). */
export const REQUISITES_PATTERN = /реквізит|реквизит|UA\d{12,}|\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}\b/i;

export const MESSAGES_PAGE_SIZE = 50;
export const MAX_MESSAGE_PAGES = 4;
export const DELAY_BETWEEN_CHATS_MS = 1000;

/** The "videos to add" tab (owner, 2026-12-14): articles that went out without a video, newest days of touches only. */
export const TOUCH_STATS_MISSING_TAB = 'Нет видео';
export const MISSING_VIDEO_DAYS = 14;
export const MISSING_VIDEO_MAX_CLIENTS = 3;
export const MISSING_VIDEO_HEADER = ['Артикул (добавить видео)', 'Касаний без видео', 'Последнее касание', 'Клиенты'];

export const TOTAL_ROW_LABEL = 'Всего';
export const DAY_CLOSED_LABEL = 'итог';
export const DAY_OPEN_LABEL = 'считается до';

export const TOUCH_STATS_HEADER = [
  'Дата касания',
  'Касаний всего',
  '1-я смена (до 16:00)',
  '2-я смена (после 16:00)',
  'Ответили',
  'Заказали',
  '% ответов',
  '% заказов',
  'Заказ: ответила в день касания',
  'Заказ: ответила позже (до 7 дней)',
  'Вибір товару: касаний',
  'Вибір товару: заказов',
  'Вибір товару: ответили',
  'Вибір товару: % ответов',
  'Вибір товару: % заказов',
  'Новий БОТ: касаний',
  'Новий БОТ: заказов',
  'Новий БОТ: ответили',
  'Новий БОТ: % ответов',
  'Новий БОТ: % заказов',
  'Статус',
  'Обновлено',
];
