/** One Google Sheet the MCP service may read. Only these: nothing else is reachable through the tools. */
export type CatalogSheet = { key: string; title: string; spreadsheetId: string; about: string };

/** The owner's business sheets for the director's dashboards (2026-12-15); all already shared with our service account. */
export const SHEET_CATALOG: CatalogSheet[] = [
  { key: 'statistics', title: 'Статистика дня', spreadsheetId: '11Z_qHYT3qV14W4w2SxTCnUcfa1AtO7eSAdsWJhYQd7o', about: 'Leads, target leads, orders, conversion and plan per shift and day, by source (agent magicbag-stats). Tab «октябрь» holds Oct–Dec: three rows per date (shift 1, shift 2, «День»). Tab «цена лида» is filled by the team.' },
  { key: 'products', title: 'анализ по товару', spreadsheetId: '1tqombP3b4gPzCGOx0KXEaNWQGVCrmNZv6EghliaCkKY', about: 'Per article: weekly sales (one column per week «ДД-ДД,ММ»), current stock column, reels dates, row colour = promo or main range (agent Валя). Tabs with discounts and the -50% list. Live stock and prices: use the BAS tools instead.' },
  { key: 'touches', title: 'Касания — эффективность', spreadsheetId: '1gzdEH9YY93QImv53Py2lRVf8K9H5imiDeH5DNGBSQBY', about: 'Bot follow-ups («касания»): sent, replied, ordered (client receipt within 7 days) per day and per week Tue–Mon, by status; articles without a video.' },
  { key: 'smm_orders', title: 'Заказы СММ', spreadsheetId: '1RKnXJP5AYnuFM1MS0SNjpyQ8Yqu8T8INFyHb6xRjMm8', about: 'Orders since 2026-12-07: date, order number, source, SMM person, link to the reel that brought it.' },
  { key: 'socials', title: 'Соцсети MagicBag', spreadsheetId: '1zMZ89nNaEEIphq-pAeFbITmqvnrXX2A1Xdqrk4RihZo', about: 'Daily Meta stats per account (Instagram 1, Instagram 2, Facebook 1, Facebook 2), one row per account per Meta day (10:00–10:00 Kyiv): followers, reach, views, interactions, comments, profile visits, posts, Reels; filled by the Meta agent since 2026-12-16. Empty cell = Meta does not give it (see «Примечание»).' },
  { key: 'returns', title: 'Заказы 2н (сервис-менеджер)', spreadsheetId: '19ZSbEV7cB8EWzz4J2174L6gYj6ZtWydm0RgTjeFAW9A', about: 'Service manager log. Tab «Сервісне звернення» (since 2026-03): one row per refusal / exchange / return / repair: date, CRM order, type, selling manager, bag article, purchase price, purchase date, reason. Also holds client names, phones and bank details — never quote them.' },
  { key: 'schedule', title: 'График смен', spreadsheetId: '1OaA1Pxl7y21mNWhrux6vOo1lWWamXqB6hCaMQQEZTno', about: 'Which manager works which shift, one tab per month; tab «managers» lists the managers.' },
];

export const findCatalogSheet = (key: string): CatalogSheet | undefined => SHEET_CATALOG.find((sheet) => sheet.key === key);
