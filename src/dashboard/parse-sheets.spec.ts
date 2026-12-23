import { parseProducts } from './parse-products';
import { parseStatistics, toIsoDate } from './parse-statistics';

describe('parseStatistics', () => {
  const row = (date: string, label: string, totals: string[]): string[] => {
    const cells = Array<string>(41).fill('0');
    cells[0] = date;
    cells[1] = label;
    cells[2] = '559';
    cells[3] = '261';
    cells[4] = '40';
    [cells[33], cells[34]] = ['17', '10'];
    [cells[36], cells[37], cells[38]] = totals;
    return cells;
  };

  it('keeps the «День» rows with the date of their shift-1 row', () => {
    const rows = [['head'], ['head'], row('14/12', '1', ['1', '1', '1']), row('', '2', ['2', '2', '2']), row('', 'День', ['872', '352', '57'])];
    const days = parseStatistics({ rows, today: new Date('2026-12-15T10:00:00Z') });

    expect(days).toHaveLength(1);
    expect(days[0]).toMatchObject({ date: '2026-12-14', leads: 872, target: 352, sold: 57 });
    expect(days[0].shifts.map((shift) => [shift.shift, shift.sold, shift.sources[0].leads])).toEqual([['1', 1, 559], ['2', 2, 559]]);
    expect(days[0].sources[0]).toEqual({ source: 'Instagram 1', leads: 559, target: 261, orders: 40 });
    expect(days[0].sources.find((source) => source.source === 'Прямой эфир')).toEqual({ source: 'Прямой эфир', leads: 17, target: 0, orders: 10 });
  });

  it('puts a month after the current one into last year', () => {
    expect(toIsoDate('28/12', new Date('2027-01-03T00:00:00Z'))).toBe('2026-12-28');
    expect(toIsoDate('День', new Date())).toBeNull();
  });
});

describe('parseProducts', () => {
  it('reads the arrival date in every way the sheet writes it', () => {
    const header = ['фото', 'дата прих', '', '', 'Приход '];
    const arrived = (cell: string): string | null => parseProducts([header, ['', cell, 'name', 'A1']]).products[0].arrived;

    expect(arrived('14.12.2026')).toBe('2026-12-14');
    expect(arrived('10,12,2026')).toBe('2026-12-10');
    expect(arrived('17.09.2026 -20%  ПОСТ ')).toBe('2026-09-17');
    expect(arrived('')).toBeNull();
  });

  it('reads week columns, the stock column and counts reels dates', () => {
    const rows = [
      ['фото', 'дата прих', '', '', 'Приход ', '24,11-01,12', '02-08,12', 'остаток08,12', 'ДАТА ВЫЛОЖЕННОГО КОНТЕНТА ', ''],
      ['', '02/10/2026', 'BALINA рюкзак 18297 BLACK, шт', '18297 BLACK', '10', '', '3', '2', '11.11', '20.11'],
      ['', '14/12/2026'],
    ];
    const result = parseProducts(rows);

    expect(result.weeks).toEqual(['24,11-01,12', '02-08,12']);
    expect(result.products).toEqual([{ article: '18297 BLACK', name: 'BALINA рюкзак 18297 BLACK', arrived: '2026-10-02', weeks: [{ week: '24,11-01,12', sold: 0 }, { week: '02-08,12', sold: 3 }], stock: 2, reels: 2 }]);
  });
});
