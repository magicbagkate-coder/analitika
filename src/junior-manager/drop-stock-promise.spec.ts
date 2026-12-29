import type { JuniorReply } from '../claude/junior-reply-shared';

import { dropStockPromise } from './drop-stock-promise';

const REPLY: JuniorReply = { text: 'Чудовий вибір 🌸 Уточню для Вас наявність шоколадного кольору і одразу напишу 💗', modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };

describe('dropStockPromise', () => {
  it('does not promise to check the stock that the card already shows (2026-12-29)', () => {
    expect(dropStockPromise(REPLY).text).toBe('Чудовий вибір 🌸');
  });

  it('keeps the promise when a manager is called', () => {
    const called: JuniorReply = { ...REPLY, handoff: 'manager' };
    expect(dropStockPromise(called)).toBe(called);
  });
});
