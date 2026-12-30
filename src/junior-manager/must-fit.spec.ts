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

describe('a roomy bag', () => {
  const ROOMY = { long: 32, short: 21, isRoomy: true };

  it('is remembered when she only asks for more (2026-12-30)', () => {
    expect(readFitNeed('покажіть ще / містка / що є в чорному?')).toEqual(ROOMY);
    expect(['велику сумку', 'нужна большая', 'вместительная', 'щось побільше'].map(readFitNeed)).toEqual([ROOMY, ROOMY, ROOMY, ROOMY]);
  });

  it('is forgotten after a word about a smaller one, and gives way to А4', () => {
    expect(readFitNeed('містка / щоб папка А4 влізла')).toEqual({ long: 32, short: 23 });
  });

  it('is not read from thanks, a discount or «more photos»', () => {
    expect(['велика дяка', 'чи велика знижка?', 'більше фото можна?', 'большое спасибо'].map(readFitNeed)).toEqual([null, null, null, null]);
  });

  it('goes by the measures, and by the look only when there are none', () => {
    expect(fitsIn(bag('ширина 37 см, висота 21 см'), ROOMY)).toBe(true);
    expect(fitsIn(BARREL, ROOMY)).toBe(false);
    expect(fitsIn({ ...bag(null), names: ["HIMAWARI рюкзак-сумка об'ємн"] }, ROOMY)).toBe(true);
    expect(fitsIn({ ...bag(null), names: ['BALINA клатч довгий велик'] }, ROOMY)).toBe(false);
    expect(fitsIn(bag(null), ROOMY)).toBe(false);
  });
});

describe('a small bag', () => {
  const SMALL = { long: 30, short: 23, isSmall: true };

  it('is remembered after «ще покажіть», in place of the big one (2026-12-30)', () => {
    expect(readFitNeed('ще покажіть / а менша є? / велику сумку на роботу')).toEqual(SMALL);
    expect(['невеличка через плече', 'не велика, білий колір', 'компактна', 'ця завелика'].map(readFitNeed)).toEqual([SMALL, SMALL, SMALL, SMALL]);
  });

  it('is not read from a clutch, a daughter, an unclear word or both sizes at once', () => {
    expect(['а клатч є?', 'для маленької доньки', 'дуже велика', 'занадто маленька', 'невеличка, але містка'].map(readFitNeed)).toEqual([null, null, null, null, null]);
    expect(readFitNeed('невелика, але щоб А4 влізло')).toEqual({ long: 32, short: 23 });
  });

  it('leaves out the wide ones, and allows a taller backpack', () => {
    expect(fitsIn(BARREL, SMALL)).toBe(true);
    expect(fitsIn(bag('ширина 35 см, висота 27 см'), SMALL)).toBe(false);
    expect(fitsIn({ ...bag('ширина 26 см, висота 30,5 см'), names: ['BALINA рюкзак'] }, SMALL)).toBe(true);
    expect(fitsIn(bag(null), SMALL)).toBe(false);
    expect(fitsIn({ ...bag(null), look: 'Невелика плечова сумка' }, SMALL)).toBe(true);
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

  it('is measured by its own sides when it is a backpack (owner, 2026-12-30)', () => {
    const ROOMY = { long: 32, short: 21, isRoomy: true };
    const backpack = { ...bag('ширина 27 см, висота 31 см, глибина 15 см'), names: ['BALINA рюкзак чорний шкіра 18337'] };
    expect(fitsIn(backpack, ROOMY)).toBe(true);
    expect(fitsIn({ ...backpack, size: 'ширина 19 см, висота 23 см, глибина 10 см' }, ROOMY)).toBe(false);
    expect(fitsIn({ ...backpack, size: null }, ROOMY)).toBe(true);
    expect(fitsIn(bag('ширина 27 см, висота 31 см, глибина 15 см'), ROOMY)).toBe(false);
  });
});
