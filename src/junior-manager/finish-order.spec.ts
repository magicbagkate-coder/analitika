import type { JuniorReply } from '../claude/junior-reply-shared';

import { finishOrder } from './finish-order';

const reply = (text: string, sendOrderForm = true): JuniorReply => ({ text, modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm, handoff: 'none', handoffReason: '' });

describe('finishOrder', () => {
  it('starts the order in one plain phrase and does not ask for the data the form asks for (owner, 2026-12-28)', () => {
    const text = 'Чудово, кремовий клатч беремо для Вас 🌸 Давайте оформимо замовлення — напишіть, будь ласка, ПІБ, телефон, місто й відділення Нової пошти 💗';
    expect(finishOrder({ reply: reply(text), lastClientText: 'Гарна, давайте, по повній передплаті' })).toMatchObject({ text: 'Чудово, оформлюємо замовлення 🌸', payment: 'full' });
  });

  it('keeps her answer to the question before it', () => {
    const text = 'Відправимо сьогодні 🌸 Білу кладемо в замовлення. Всередині три відділення. Оформлюємо?';
    expect(finishOrder({ reply: reply(text), lastClientText: 'Беру, коли відправите?' }).text).toBe('Відправимо сьогодні 🌸 Всередині три відділення. Оформлюємо замовлення 🌸');
  });

  it('takes a way to pay only from a plain choice', () => {
    const paymentFor = (lastClientText: string) => finishOrder({ reply: reply('Чудово!'), lastClientText }).payment;
    expect(paymentFor('Беру, накладений платіж')).toBe('on-delivery');
    ['Наложеним можна?', 'не хочу повну передплату', 'на рахунок або при отриманні', 'беру'].forEach((text) => expect(paymentFor(text)).toBeUndefined());
  });

  it('does not say «оформлюємо замовлення» again when it was her question (owner, 2026-12-29)', () => {
    expect(finishOrder({ reply: reply('Чудово, оформлюємо замовлення 🌸'), lastClientText: 'так', wasOffered: true }).text).toBe('Чудово 💗');
    expect(finishOrder({ reply: reply('Відправимо завтра 🌸 Оформлюємо замовлення 🌸'), lastClientText: 'так, а коли?', wasOffered: true }).text).toBe('Відправимо завтра 🌸');
  });

  it('leaves other replies alone', () => {
    const other = reply('Давайте оформимо?', false);
    expect(finishOrder({ reply: other, lastClientText: '' })).toBe(other);
  });
});
