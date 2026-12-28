import type { JuniorReply } from '../claude/junior-reply-shared';

import { correctDispatchDay } from './correct-dispatch-day';

const MONDAY_MORNING = new Date('2026-12-28T08:00:00Z');
const MONDAY_AFTERNOON = new Date('2026-12-28T12:00:00Z');
const FRIDAY_AFTERNOON = new Date('2027-01-15T12:00:00Z');
const reply = (text: string): JuniorReply => ({ text, modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' });
const fix = (text: string, now: Date): string => correctDispatchDay({ reply: reply(text), lastClientText: 'коли відправите?', now }).text;

describe('correctDispatchDay', () => {
  it('replaces a promise the shop cannot keep', () => {
    expect(fix('Чорна є 🖤 Відправимо сьогодні 🌸', MONDAY_AFTERNOON)).toBe('Чорна є 🖤 Після підтвердження оплати відправимо завтра, у вівторок 🌸');
    expect(fix('Відправимо завтра 🌸', FRIDAY_AFTERNOON)).toBe('Після підтвердження оплати відправимо у понеділок 🌸');
  });

  it('adds the condition about the payment to «сьогодні» in the morning', () => {
    expect(fix('Так, відправимо сьогодні.', MONDAY_MORNING)).toContain('Якщо оплата буде підтверджена сьогодні до 12:00');
  });

  it('leaves the parcel of a client who has already ordered to a manager', () => {
    const answered = correctDispatchDay({ reply: reply('Відправимо завтра 🌸'), lastClientText: 'Я вже замовила у вас сумку вчора, коли її відправите?', now: MONDAY_AFTERNOON });
    expect(answered).toMatchObject({ handoff: 'manager', text: 'Зараз уточню для Вас і одразу напишу 🌸' });
  });

  it('leaves a right promise and other sentences alone', () => {
    ['Після підтвердження оплати відправимо завтра, у вівторок 🌸', 'Чекаю на Вас завтра 🌸', 'Сьогоднішні посилки вже відправили 🌸', 'Відправити Вам завтра?'].forEach((text) => expect(fix(text, MONDAY_AFTERNOON)).toBe(text));
  });
});
