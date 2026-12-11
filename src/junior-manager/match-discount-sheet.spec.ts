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
});
