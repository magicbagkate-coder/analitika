import { matchDiscountSheet } from './match-discount-sheet';

const variants = [
  { variant: 'M1234-F D..GREY', model: 'M1234-F' },
  { variant: 'M1234-F BLACK', model: 'M1234-F' },
  { variant: '01014.1100 KAHVE', model: '01014.1100' },
  { variant: 'M1103 COFFEE', model: 'M1103' },
  { variant: 'BLACK', model: '' },
];
const row = (price: string, article: string): string[] => ['', '', price, article, '', '', '', ''];

describe('matchDiscountSheet', () => {
  it('does not mistake the number inside an article for a price, however its dots are typed', () => {
    const rows = [row('-1000грн скидка 3600грн', 'M1234-F D.GREY-1000 грн'), row('', 'M1234-F BLACK -1000 грн')];
    expect(matchDiscountSheet({ rows, variants })).toEqual({ 'M1234-F D..GREY': 2600, 'M1234-F BLACK': 2600 });
  });

  it('keeps the price of the group for a row of the same model without a price', () => {
    const rows = [row('3600грн -1000 грн', 'M1234-F BLACK'), row('', 'M1234-F D.GREY')];
    expect(matchDiscountSheet({ rows, variants })).toEqual({ 'M1234-F BLACK': 2600, 'M1234-F D..GREY': 2600 });
  });

  it('does not carry the price over to another model', () => {
    const rows = [row('3600грн -1000 грн', 'M1234-F BLACK'), row('', 'M1103 COFFEE')];
    expect(matchDiscountSheet({ rows, variants })).toEqual({ 'M1234-F BLACK': 2600 });
  });

  it('reads a price written next to the article and an article inside a price cell', () => {
    const rows = [row('', 'M1103 COFFEE  2950грн ЦЕНА ДЛЯ ИНСТЫ'), row('01014.1100 KAHVE -1000 грн  5600грн', 'TONY BELLUCCI сумка 01014.1100 KAHVE')];
    expect(matchDiscountSheet({ rows, variants })).toEqual({ 'M1103 COFFEE': 2950, '01014.1100 KAHVE': 4600 });
  });

  it('takes "-1000 грн" off the full 1С price when the row names no price', () => {
    const rows = [row('-1000 грн', 'M1103 COFFEE'), row('-20%', 'M1234-F BLACK')];
    const withRegular = [{ variant: 'M1103 COFFEE', model: 'M1103', regularPrice: 3200 }, { variant: 'M1234-F BLACK', model: 'M1234-F', regularPrice: 3600 }];
    expect(matchDiscountSheet({ rows, variants: withRegular })).toEqual({ 'M1103 COFFEE': 2200, 'M1234-F BLACK': 2880 });
  });

  it('keeps the price the row names even when it also has a discount sign and 1С has a full price', () => {
    const rows = [row('3500-1000 грн', 'M1103 COFFEE')];
    expect(matchDiscountSheet({ rows, variants: [{ variant: 'M1103 COFFEE', model: 'M1103', regularPrice: 3200 }] })).toEqual({ 'M1103 COFFEE': 2500 });
  });

  it('leaves a "-1000 грн" row alone when 1С has no full price for the variant', () => {
    expect(matchDiscountSheet({ rows: [row('-1000 грн', 'M1103 COFFEE')], variants })).toEqual({});
  });

  it('ignores a "variant" without a digit', () => {
    expect(matchDiscountSheet({ rows: [row('✅ 2500 грн', 'BLACK')], variants })).toEqual({});
  });

  it('keeps the group price when the first colour of the group is sold out', () => {
    const rows = [row('3950-50%', '89-8556-1 BORDO'), row('', '89-8556-1 BROWN'), row('', '89-8556-1 GREY')];
    const inStock = [{ variant: '89-8556-1 BROWN', model: '89-8556-1' }, { variant: '89-8556-1 GREY', model: '89-8556-1' }];
    expect(matchDiscountSheet({ rows, variants: inStock })).toEqual({ '89-8556-1 BROWN': 1975, '89-8556-1 GREY': 1975 });
  });

  it('keeps the group price for sibling articles under one merged cell', () => {
    const rows = [row('5600грн -2000 грн', 'сумка 01014.219 OPEN, 01014.219 OPEN'), row('', 'сумка 01014.286 BROWN'), row('-20%2500', ' F6001 COFFEE'), row('', 'F6001-1 COFFEE')];
    const siblings = [['01014.219 OPEN', '01014.219'], ['01014.286 BROWN', '01014.286'], ['F6001 COFFEE', 'F6001'], ['F6001-1 COFFEE', 'F6001-1']].map(([variant, model]) => ({ variant, model }));
    expect(matchDiscountSheet({ rows, variants: siblings })).toEqual({ '01014.219 OPEN': 3600, '01014.286 BROWN': 3600, 'F6001 COFFEE': 2000, 'F6001-1 COFFEE': 2000 });
  });

  it('takes the carried "-1000 грн" off each colour\'s own full price', () => {
    const rows = [row('-1000 грн', 'M1309 BLACK'), row('', 'M1309 COFFEE')];
    const priced = [{ variant: 'M1309 BLACK', model: 'M1309', regularPrice: 3800 }, { variant: 'M1309 COFFEE', model: 'M1309', regularPrice: 3900 }];
    expect(matchDiscountSheet({ rows, variants: priced })).toEqual({ 'M1309 BLACK': 2800, 'M1309 COFFEE': 2900 });
  });

  it('does not carry a price past an unpriced group of another model', () => {
    const rows = [row('2950-20%', 'M1234-F BLACK'), row('', 'M1103 COFFEE'), row('', 'M1234-F D.GREY')];
    expect(matchDiscountSheet({ rows, variants })).toEqual({ 'M1234-F BLACK': 2360 });
  });
});
