import { toIsoDate } from './parse-statistics';

/** One row of «анализ по товару» → «Реклама» (agent Валя writes it from the daily ad reports, since 2026-12-15). */
export type AdDay = { date: string; account: string; leads: number; target: number; sales: number; adSpend: number; otherSpend: number; himawariSpend: number; himawariSales: number; bagsSpend: number; bagsSales: number; polandSpend: number; polandSales: number };
/** One order of «Заказы СММ»: which SMM brought it and whether a Reels link is given. */
export type SmmOrder = { date: string; smm: string; source: string; hasReels: boolean };

const number = (cell: string | undefined): number => Number((cell ?? '').replace(/\s/g, '').replace(',', '.')) || 0;

/** Columns are found by their header names, so Валя may add columns without breaking the page. */
export function parseAds(rows: string[][]): AdDay[] {
  const header = (rows[0] ?? []).map((cell) => cell.trim());
  const at = (name: string): number => header.indexOf(name);
  const columns = { date: at('Дата'), account: at('Аккаунт'), leads: at('Лиды все'), target: at('Целевые лиды'), sales: at('Продажи'), ad: at('Бюджет реклама $'), other: at('Прочие расходы $'), himawari: at('Химавари бюджет $'), himawariSales: at('Химавари продажи'), bags: at('Сумки бюджет $'), bagsSales: at('Сумки продажи'), poland: at('Польша $'), polandSales: at('Польша продажи') };
  if (columns.date < 0 || columns.account < 0) return [];
  return rows.slice(1).flatMap((row): AdDay[] => {
    const date = (row[columns.date] ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
    const cell = (index: number): number => (index >= 0 ? number(row[index]) : 0);
    return [{ date, account: (row[columns.account] ?? '').trim(), leads: cell(columns.leads), target: cell(columns.target), sales: cell(columns.sales), adSpend: cell(columns.ad), otherSpend: cell(columns.other), himawariSpend: cell(columns.himawari), himawariSales: cell(columns.himawariSales), bagsSpend: cell(columns.bags), bagsSales: cell(columns.bagsSales), polandSpend: cell(columns.poland), polandSales: cell(columns.polandSales) }];
  });
}

/** «Заказы СММ» → «заказы»: Дата (ДД.ММ.ГГГГ) | Номер заказа | Источник | СММ | Ссылка на Reels. */
export function parseSmmOrders(rows: string[][]): SmmOrder[] {
  return rows.slice(1).flatMap((row): SmmOrder[] => {
    const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec((row[0] ?? '').trim());
    if (!match) return [];
    const smm = (row[3] ?? '').replace(/\s+/g, ' ').trim();
    return [{ date: `${match[3]}-${match[2]}-${match[1]}`, smm: smm || 'СММ не отмечена', source: (row[2] ?? '').trim(), hasReels: (row[4] ?? '').trim() !== '' }];
  });
}

/** Dates of published Reels from the content columns of «отчет» («11.11» cells), one per article and date. */
export function reelDates(params: { rows: string[][]; today: Date }): string[] {
  const header = (params.rows[0] ?? []).map((cell) => cell.trim());
  const start = header.findIndex((cell) => /ДАТА ВЫЛОЖЕННОГО КОНТЕНТА/i.test(cell));
  if (start < 0) return [];
  const end = header.findIndex((cell, index) => index > start && /ДАТА выложеных постов/i.test(cell));
  return params.rows.slice(1).flatMap((row) => row.slice(start, end > start ? end : undefined).flatMap((cell) => {
    const date = toIsoDate(cell.trim().replace(/,/g, '.'), params.today);
    return date ? [date] : [];
  }));
}
