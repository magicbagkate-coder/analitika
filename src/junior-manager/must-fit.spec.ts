import type { Product } from './shop-data.types';

import { describeCapacity, fitsIn, readFitNeed, readInches } from './must-fit';

const bag = (size: string | null, features?: string): Product => ({ key: 'X', title: '', names: [], price: 1, size, colours: [], photoIds: [], features });
const SHOPPER = bag('ширина 38 см, висота 38 см, глибина 6 см');
const BARREL = bag('ширина 25 см, висота 16 см, глибина 11 см');

describe('readFitNeed', () => {
  it('reads the inches however she writes them', () => {
    expect(['ноутбук 15,6', 'під ноутбук 14 дюймів', 'макбук 13"', '17.3″'].map(readInches)).toEqual([15.6, 14, 13, 17.3]);
    expect(['ноутбук до 1500 грн', 'ноутбук, висота 15 см', 'сумка 15'].map(readInches)).toEqual([null, null, null]);
  });

  it('takes a usual laptop when she did not say, and papers for А4', () => {
    expect(readFitNeed('коричнева / Вітаю, під ноутбук що є?')).toMatchObject({ long: 37, short: 25 });
    expect(readFitNeed('чорна під А4')).toEqual({ long: 32, short: 23 });
    expect(readFitNeed('чорна сумка')).toBeNull();
  });

  it('forgets the laptop when she turns to a small bag', () => {
    expect(readFitNeed('а клатч є? / під ноутбук 15.6')).toBeNull();
  });
});

describe('fitsIn', () => {
  it('goes by the measures: a barrel bag 25 cm wide is not for a laptop (2026-12-29)', () => {
    const need = { long: 37, short: 25, inches: 15.6 };
    expect(fitsIn(SHOPPER, need)).toBe(true);
    expect(fitsIn(BARREL, need)).toBe(false);
    expect(fitsIn(bag(null), need)).toBe(false);
  });

  it('believes the laptop pocket named on the site, up to its inches', () => {
    const backpack = bag('ширина 27 см, висота 31 см', "Ноутбук до 15″ (м'яке відділення)");
    expect(fitsIn(backpack, { long: 37, short: 25, inches: 15.6 })).toBe(true);
    expect(fitsIn(backpack, { long: 41, short: 28, inches: 17.3 })).toBe(false);
  });
});

describe('describeCapacity', () => {
  it('says what fits in and what does not', () => {
    expect(describeCapacity(SHOPPER)).toContain('ноутбук до 15,6 дюймів');
    expect(describeCapacity(BARREL)).toContain('НЕ вмістяться');
    expect(describeCapacity(bag('ширина 32 см, висота 23 см'))).toContain('документи А4; ноутбук — НІ');
    expect(describeCapacity(bag(null))).toBe('');
  });
});
