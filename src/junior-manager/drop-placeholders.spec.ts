import type { JuniorReply } from '../claude/junior-reply-shared';

import { dropPlaceholders } from './drop-placeholders';

const reply = (text: string): JuniorReply => ({ text, modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' });

describe('dropPlaceholders', () => {
  it('removes the action marks and leaves a normal answer alone', () => {
    expect(dropPlaceholders(reply('Як Вам вона? 🌸 [+фото] [→ менеджер]')).text).toBe('Як Вам вона? 🌸');
  });

  it('drops only the sentence with an unfilled placeholder', () => {
    expect(dropPlaceholders(reply('Розмір [розмір] 💗 Надсилаю фото, як Вам вона? 🌸')).text).toBe('Надсилаю фото, як Вам вона? 🌸');
  });

  it('asks a manager when nothing else is left', () => {
    expect(dropPlaceholders(reply('Коштує [ціна] 💗'))).toMatchObject({ text: 'Хвилинку, уточню для Вас 🙏', handoff: 'manager' });
  });
});
