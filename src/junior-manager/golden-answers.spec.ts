import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { describeGoldenAnswers, readGoldenAnswers } from './golden-answers';
import { findGoldenAnswers } from './similar-replies';

const GOLDEN = [
  { situation: 'payment_methods', client: 'Зараз немає всієї суми, зарплата в пʼятницю', answer: 'Або забронюємо сумочку для Вас на тиждень, бронь 500 грн 💗', byOwner: true },
  { situation: 'price_question', client: 'Яка ціна?', answer: 'Ця модель коштує [ціна] 💗', byOwner: false },
  { situation: 'price_question', client: 'без відповіді' },
];

describe('golden answers', () => {
  it('reads the file, skips broken items and keeps the paid booking the raw-reply filter would drop', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'golden-')), 'golden.json');
    writeFileSync(path, JSON.stringify(GOLDEN));
    const exchanges = readGoldenAnswers(path);

    expect(exchanges).toHaveLength(2);
    expect(findGoldenAnswers({ exchanges, clientText: 'зарплата буде пізніше', limit: 5 })[0].manager).toContain('бронь 500 грн');
    expect(readGoldenAnswers(`${path}.missing`)).toEqual([]);
  });

  it('tells her to fill the placeholders from the card', () => {
    expect(describeGoldenAnswers([{ situation: '', client: 'Яка ціна?', manager: 'Коштує [ціна]', fromOrder: false }])).toContain('заміни фактами з картки');
    expect(describeGoldenAnswers([])).toBe('');
  });
});
