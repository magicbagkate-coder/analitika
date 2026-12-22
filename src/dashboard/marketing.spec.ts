import { summarizeAds } from './marketing-summary';
import { summarizeSmm } from './smm-summary';
import { parseAds, parseSmmOrders, reelDates } from './parse-marketing';

const NOW = new Date('2026-12-15T10:00:00Z');

describe('ads', () => {
  const header = ['Дата', 'Аккаунт', 'Лиды все', 'Цена лида $', 'Целевые лиды', 'Цена Ц лида $', 'Продажи', 'Конверсия Ц %', 'Цена покупателя $', 'Бюджет реклама $', 'Прочие расходы $', 'Химавари бюджет $', 'Химавари продажи', 'Сумки бюджет $', 'Сумки продажи', 'Польша $', 'Польша продажи', 'Примечание'];
  const rows = [header, ['2026-12-14', '2', '261', '0,35', '75', '1,21', '9', '12', '10,11', '50', '41', '11', '4', '39', '5', '21', '0'], ['2026-12-14', '1', '603', '', '', '', '40', '', '6,73', '269'], ['2026-11-03', '1', '500', '', '', '', '30', '', '', '269'], ['итого', '1']];

  it('reads the rows by header names and skips rows without a date', () => {
    const days = parseAds(rows);
    expect(days).toHaveLength(3);
    expect(days[0]).toMatchObject({ date: '2026-12-14', account: '2', sales: 9, adSpend: 50, otherSpend: 41, himawariSpend: 11, polandSpend: 21 });
  });

  it('counts spend with other costs, Poland apart, and the cost per buyer for the month and the last reported day', () => {
    const summary = summarizeAds({ days: parseAds(rows), now: NOW }) as { windows: { day: string[] }; month: { spend: number; sales: number; buyer_cost: number; poland: { spend: number } }; day: { sales: number }; previous_month: { sales: number } };
    expect(summary.month).toMatchObject({ spend: 360, sales: 49, buyer_cost: 7.35, poland: { spend: 21 } });
    expect(summary.previous_month.sales).toBe(30);
    expect(summary.windows.day).toEqual(['2026-12-14', '2026-12-14']);
    expect(summary.day.sales).toBe(49);
  });
});

describe('smm', () => {
  const header = ['Дата', 'Номер', 'Источник', 'СММ', 'Reels'];
  const reels = reelDates({ rows: [['фото', 'ДАТА ВЫЛОЖЕННОГО КОНТЕНТА ', '', 'ДАТА выложеных постов'], ['', '11.12', '14,12', '13.12'], ['', '02.12']], today: NOW });
  type Summary = { rows: Array<{ smm: string; month: number; previous_month: number | null; day: number; previous_day: number }>; comparable: boolean; weeks: Array<{ from: string; orders: Array<{ smm: string; count: number }> }>; days: Array<{ date: string; orders: Array<{ smm: string; count: number }> }>; reels: { month: number; day: number; previous_day: number } };

  const busyDay = (date: string): string[][] => Array.from({ length: 5 }, () => [date, '0', 'Инста 1', 'Лєра']);

  it('counts only SMMs, and holds back the comparison while the sheet does not cover last month (one mistyped old date does not count)', () => {
    const orders = parseSmmOrders([header, ['17.10.2026', '7', 'Инста 1', 'Саша'], ...busyDay('07.12.2026'), ['14.12.2026', '1', 'Инста 1', 'Катя ', 'https://x'], ['13.12.2026', '2', 'Инста 1', 'Катя'], ['12.12.2026', '3', 'Инста 1', '']]);
    const summary = summarizeSmm({ orders, reels, now: NOW }) as Summary;

    expect(summary.rows.find((row) => row.smm === 'Катя')).toEqual({ smm: 'Катя', month: 2, previous_month: null, day: 1, previous_day: 1 });
    expect(summary.comparable).toBe(false);
    expect(summary.days.map((d) => d.date)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14']);
    expect(summary.days[7].orders.find((item) => item.smm === 'Катя')?.count).toBe(1);
    expect(summary.weeks.map((week) => week.from)).toEqual(['2026-12-08']);
    expect(summary.reels).toMatchObject({ month: 3, day: 1, previous_day: 0 });
  });

  it('compares with last month and charts every covered week once the sheet is old enough', () => {
    const orders = parseSmmOrders([header, ...busyDay('01.11.2026'), ['05.11.2026', '9', 'ФБ 1', 'Саша'], ['05.12.2026', '1', 'ФБ 1', 'Саша'], ['14.12.2026', '2', 'Инста 1', 'Саша'], ['13.12.2026', '3', 'Инста 1', 'Саша']]);
    const summary = summarizeSmm({ orders, reels, now: NOW }) as Summary;

    expect(summary.comparable).toBe(true);
    expect(summary.rows.find((row) => row.smm === 'Саша')).toEqual({ smm: 'Саша', month: 3, previous_month: 1, day: 1, previous_day: 1 });
    expect(summary.weeks.slice(-2).map((week) => week.from)).toEqual(['2026-12-01', '2026-12-08']);
  });
});
