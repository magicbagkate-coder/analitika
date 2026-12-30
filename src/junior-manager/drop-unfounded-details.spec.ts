import type { Product } from './shop-data.types';

import { dropUnfoundedDetails } from './drop-unfounded-details';

const bag = (look: string | undefined, names: string[] = []): Product => ({ key: 'X', title: '', names, price: 1, size: null, colours: [], photoIds: [], look });
/** The real card of Y3112-P. */
const CLUTCH = bag('Клатч-конверт. Закривається металевим овальним замком-клямкою. Ремінець через плече шкіряний (не ланцюжок); ззаду кишеня на блискавці.', ['BALINA клатч довгий велик метал застібка чорний']);
const check = (text: string, product = CLUTCH): string => dropUnfoundedDetails({ text, product });

describe('dropUnfoundedDetails', () => {
  it('drops the zip and the gold the card does not know (2026-12-30)', () => {
    expect(check('Чорний клатч на блискавці зі шкіри із зернистим тисненням, тонкий ремінець через плече, золотисті деталі. Вартість 2800 грн'))
      .toBe('Чорний клатч зі шкіри із зернистим тисненням, тонкий ремінець через плече, металеві деталі. Вартість 2800 грн');
    expect(check('Чорний клатч, закривається на блискавку, зі сріблястою фурнітурою')).toBe('Чорний клатч, з металевою фурнітурою');
    expect(check('Клатч на тонкому ланцюжку')).toBe('Клатч на тонкому ремінці');
  });

  it('leaves a true denial alone', () => {
    const text = 'Ремінець шкіряний, не ланцюжок, а закривається не на блискавці, а на замочок';
    expect(check(text)).toBe(text);
  });

  it('keeps the zip of a pocket', () => {
    expect(check('Чорний клатч, ззаду кишеня на блискавці 🖤')).toBe('Чорний клатч, ззаду кишеня на блискавці 🖤');
  });

  it('keeps what the card says, and everything when there is no description', () => {
    const text = 'Клатч на блискавці, золотисті деталі, на ланцюжку';
    expect(check(text, bag('Верхня блискавка, золотиста фурнітура, ланцюжок'))).toBe(text);
    expect(check(text, bag(undefined))).toBe(text);
    expect(check('Сумка на блискавці', bag('Сумка', ['клатч закр карм на молн попереду']))).toBe('Сумка');
  });
});
