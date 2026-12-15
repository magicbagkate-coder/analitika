import { summarizeAds } from './marketing-summary';
import { summarizeSmmWeeks } from './smm-summary';
import { parseAds, parseSmmOrders, reelDates } from './parse-marketing';

const NOW = new Date('2026-12-15T10:00:00Z');

describe('ads', () => {
  const header = ['Дата', 'Аккаунт', 'Лиды все', 'Цена лида $', 'Целевые лиды', 'Цена Ц лида $', 'Продажи', 'Конверсия Ц %', 'Цена покупателя $', 'Бюджет реклама $', 'Прочие расходы $', 'Химавари бюджет $', 'Химавари продажи', 'Сумки бюджет $', 'Сумки продажи', 'Польша $', 'Польша продажи', 'Примечание'];
  const rows = [header, ['2026-12-14', '2', '261', '0,35', '75', '1,21', '9', '12', '10,11', '50', '41', '11', '4', '39', '5', '21', '0'], ['2026-12-14', '1', '603', '', '', '', '40', '', '6,73', '269'], ['2026-12-01', '1', '500', '', '', '', '30', '', '', '269'], ['итого', '1']];

  it('reads the rows by header names and skips rows without a date', () => {
    const days = parseAds(rows);
    expect(days).toHaveLength(3);
    expect(days[0]).toMatchObject({ date: '2026-12-14', account: '2', sales: 9, adSpend: 50, otherSpend: 41, himawariSpend: 11, polandSpend: 21 });
  });

  it('counts spend with other costs, Poland apart, and the cost per buyer for the last 7 days', () => {
    const summary = summarizeAds({ days: parseAds(rows), now: NOW }) as { this_week: { spend: number; sales: number; buyer_cost: number; poland: { spend: number } }; last_week: { sales: number } };
    expect(summary.this_week).toMatchObject({ spend: 360, sales: 49, buyer_cost: 7.35, poland: { spend: 21 } });
    expect(summary.last_week.sales).toBe(30);
  });
});

describe('smm', () => {
  const header = ['Дата', 'Номер', 'Источник', 'СММ', 'Reels'];
  const reels = reelDates({ rows: [['фото', 'ДАТА ВЫЛОЖЕННОГО КОНТЕНТА ', '', 'ДАТА выложеных постов'], ['', '11.12', '14,12', '13.12'], ['', '02.12']], today: NOW });
  type Summary = { rows: Array<{ smm: string; this_week: number; last_week: number | null }>; compare_from: string | null; weeks: Array<{ from: string; orders: Array<{ smm: string; count: number }> }>; reels_this_week: number; reels_last_week: number };

  it('counts only SMMs, and holds back the comparison while the sheet does not cover last week', () => {
    const orders = parseSmmOrders([header, ['07.12.2026', '0', 'Инста 1', 'Саша'], ['14.12.2026', '1', 'Инста 1', 'Катя ', 'https://x'], ['13.12.2026', '2', 'Инста 1', 'Катя'], ['12.12.2026', '3', 'Инста 1', '']]);
    const summary = summarizeSmmWeeks({ orders, reels, now: NOW }) as Summary;

    expect(summary.rows).toEqual([{ smm: 'Катя', this_week: 2, last_week: null }]);
    expect(summary.compare_from).toBe('2026-12-21');
    expect(summary.weeks.map((week) => week.from)).toEqual(['2026-12-08']);
    expect([summary.reels_this_week, summary.reels_last_week]).toEqual([2, 1]);
  });

  it('compares with last week and charts every covered week once the sheet is old enough', () => {
    const orders = parseSmmOrders([header, ['30.11.2026', '0', 'Инста 1', 'Лєра'], ['05.12.2026', '1', 'ФБ 1', 'Саша'], ['14.12.2026', '2', 'Инста 1', 'Саша'], ['13.12.2026', '3', 'Инста 1', 'Саша']]);
    const summary = summarizeSmmWeeks({ orders, reels, now: NOW }) as Summary;

    expect(summary.compare_from).toBeNull();
    expect(summary.rows.find((row) => row.smm === 'Саша')).toEqual({ smm: 'Саша', this_week: 2, last_week: 1 });
    expect(summary.weeks.map((week) => week.from)).toEqual(['2026-12-01', '2026-12-08']);
  });
});
