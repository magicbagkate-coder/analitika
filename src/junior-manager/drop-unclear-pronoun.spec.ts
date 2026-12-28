import type { JuniorReply } from '../claude/junior-reply-shared';

import { dropUnclearPronoun } from './drop-unclear-pronoun';

const reply = (text: string): JuniorReply => ({ text, modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' });

describe('dropUnclearPronoun', () => {
  it('takes out «їй дуже личить» said about the bag (2026-12-28)', () => {
    const text = 'Світлий їй дуже личить 🌸 Кремовий — теплий ніжний відтінок, а є ще білий. Надсилаю фото 💗';
    expect(dropUnclearPronoun(reply(text)).text).toBe('Гарний вибір 🌸 Кремовий — теплий ніжний відтінок, а є ще білий. Надсилаю фото 💗');
  });

  it('leaves «чи їй подобається» about her daughter and «Вам личить» alone', () => {
    ['Який колір їй ближчий? 💗', 'Такий колір Вам дуже личить 🌸'].forEach((text) => expect(dropUnclearPronoun(reply(text)).text).toBe(text));
  });
});
