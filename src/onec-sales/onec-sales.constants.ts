/** The first month of receipt invoices in 1С (checked 2026-12-17: none before January 2024). */
export const RECEIPTS_FROM = { year: 2024, month: 1 };

/** Receipt invoices are read again after this; until then, and while they are read, the previous copy is used. */
export const RECEIPTS_REFRESH_MS = 6 * 60 * 60 * 1000;

/** 1С answers one month of documents in about a second; a minute is a broken answer. */
export const ONEC_DOCUMENTS_TIMEOUT_MS = 60_000;

/** 1С refuses a period longer than 31 days per request. */
export const ONEC_MAX_PERIOD_DAYS = 31;

/** «D- 2002634705328» on the INSTAGRAM warehouse is not a bag: the owner left it out of revenue and cost (2026-12-21). */
export const NOT_GOODS_BARCODES = ['2002634705328'];
