import type { Product } from './shop-data.types';

import { isLeatherBag, isMiscalled, isOfKind, readBagKind } from './bag-kind';

const named = (name: string): Product => ({ key: 'X', title: '', names: [name], price: null, size: null, colours: [], photoIds: [] });
const SHOPPER = named('BALINA шоппер високий довгі ручки чорний шкіра C1157H BLACK');
const BACKPACK = named('BALINA рюкзак клапан з хлястик чорний шкіра 18337 BLACK');

describe('bag kind', () => {
  it('reads what she looks for from her latest word about it', () => {
    expect(readBagKind('побільше, не білий / Вітаю, рюкзак цікавить')).toBe('backpack');
    expect(readBagKind('а сумка є? / Вітаю, рюкзак цікавить')).toBe('bag');
    expect(readBagKind('сумку або рюкзак')).toBeNull();
    expect(readBagKind('рюкзак-сумка є?')).toBe('backpack');
    expect(readBagKind('Вітаю')).toBeNull();
  });

  it('trusts 1С, not the text: a shopper is no backpack (2026-12-30)', () => {
    expect(isOfKind(SHOPPER, 'backpack')).toBe(false);
    expect(isOfKind(BACKPACK, 'backpack')).toBe(true);
    expect(isOfKind(SHOPPER, null)).toBe(true);
    expect(isMiscalled(SHOPPER, 'Шкіряний рюкзак чорного кольору')).toBe(true);
    expect(isMiscalled(BACKPACK, 'Шкіряний рюкзак чорного кольору')).toBe(false);
  });

  it('does not take textile with leather trim for leather', () => {
    expect(isLeatherBag(BACKPACK)).toBe(true);
    expect(isLeatherBag(named('BALINA рюкзак чорний текстиль+ шкіра YX-23262'))).toBe(false);
  });
});
