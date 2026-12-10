import { parseStockRows } from './parse-stock-rows';

describe('parseStockRows', () => {
  it('reads the 1С report: skips the header, the total and empty or zero rows', () => {
    const rows = [
      ['Номенклатура, Ед. изм.', 'Характеристика', 'Итого'],
      ['TONY BELLUCCI бочонок пітон чорний шкіра 01044.356 BLACK, шт', '01044.356 BLACK', '3'],
      ['BALINA сумка без характеристики, шт', '', '2'],
      ['BALINA сумка продана, шт', 'M1 BLACK', '0'],
      ['МАРИНА АДАМЕНКО сумка, шт', 'MA-034-213 MINK', '1 200,000'],
      ['Итого', '', '2 325,000'],
    ];

    expect(parseStockRows(rows)).toEqual([
      { name: 'TONY BELLUCCI бочонок пітон чорний шкіра 01044.356 BLACK', variant: '01044.356 BLACK', model: '01044.356', available: 3 },
      { name: 'МАРИНА АДАМЕНКО сумка', variant: 'MA-034-213 MINK', model: 'MA-034-213', available: 1200 },
    ]);
  });
});
