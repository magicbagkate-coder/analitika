import { parsePromoPrice } from './parse-promo-price';

describe('parsePromoPrice', () => {
  it.each([
    ['Ціна: \n❌ 4800 грн\n✅ 3800 грн', 3800],
    ['Ціна: \n❌ 3500 грн -20% маг\n✅ 2500 грн', 2500],
    ['5800грн -1000 грн', 4800],
    ['3500-1000 грн ', 2500],
    ['3200-1000 грн  ЦЕНА ДЛЯ ИНСТЫ ', 2200],
    ['-1000грн скидка 3600грн', 2600],
    ['-1000 грн 3200 грн', 2200],
    ['3500грн -50%', 1750],
    ['-50%2950грн ', 1475],
    ['-20% 3500 грн ', 2800],
    ['995 грн  -20%+маг ТЕЛЕГРАМ', 796],
    ['4200 грн -20% + маг', 3360],
    ['АКЦИЯ 2500грн ', 2500],
    ['2950грн ЦЕНА ДЛЯ ИНСТЫ ', 2950],
    ['1995 грн  Цена ', 1995],
    ['4800грн /3800 грн ', 3800],
  ])('reads "%s" as %i', (text, expected) => {
    expect(parsePromoPrice(text)).toBe(expected);
  });

  it.each([[''], ['телеграм'], ['3500'], ['-1000 грн'], ['-20%']])('says nothing about "%s"', (text) => {
    expect(parsePromoPrice(text)).toBeNull();
  });

  it('rejects a result too small to be a bag price', () => {
    expect(parsePromoPrice('✅ 234 грн')).toBeNull();
  });
});

describe('a percent written with a space', () => {
  it('reads «3800-20 %» as 3040', () => {
    expect(parsePromoPrice('3800-20 % ')).toBe(3040);
  });
});
