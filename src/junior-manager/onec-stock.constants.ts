/** The only warehouses the shop sells from (owner, 2026-12-11: «остальными складами мы не пользуемся»). */
export const SALE_WAREHOUSES = ['Склад Galantyle_Сумки', 'Склад Раса', 'Склад _Одесса', 'INSTAGRAM'];

/** The full list is ~10 MB and takes ~25 s: asked every 10 minutes, with a generous timeout. */
export const ONEC_REFRESH_AFTER_MS = 10 * 60 * 1000;
export const ONEC_REQUEST_TIMEOUT_MS = 90 * 1000;

/** After a failure the next try comes this soon: waiting the full 10 minutes left Alina on an 18-day-old file after a restart (2026-12-28). */
export const ONEC_RETRY_AFTER_MS = 30 * 1000;
/** 1С data older than this is not trusted any more: the agent falls back to the latest stock file, which is usually much older. */
export const ONEC_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** The last good 1С numbers, kept next to the stock files so that a restart starts from them. */
export const ONEC_SNAPSHOT_FILE = 'onec_snapshot.json';
