import { checkTable, toNumber } from './dynamics-recognizer';

describe('checkTable', () => {
  it('keeps the table the model read and drops rows without a manager', () => {
    const table = checkTable({ period: ' 01–15.12 ', title: 'Продажі', columns: ['Сума', 'Конверсія'], rows: [{ manager: 'Оля', values: ['120 000 грн', '18%'] }, { manager: '', values: ['1'] }, { values: ['x'] }], doubts: '' });

    expect(table).toEqual({ period: '01–15.12', title: 'Продажі', columns: ['Сума', 'Конверсія'], rows: [{ manager: 'Оля', values: ['120 000 грн', '18%'] }], doubts: '' });
  });

  it('survives an answer of the wrong shape', () => {
    expect(checkTable(null)).toEqual({ period: '', title: '', columns: [], rows: [], doubts: '' });
    expect(checkTable({ rows: 'oops', columns: 5 }).rows).toEqual([]);
  });
});

describe('toNumber', () => {
  it('reads money, percent and plain numbers; leaves text empty', () => {
    expect(toNumber('12 345,50 грн')).toBe('12345.5');
    expect(toNumber('17,8%')).toBe('17.8');
    expect(toNumber('42')).toBe('42');
    expect(toNumber('—')).toBe('');
  });
});
