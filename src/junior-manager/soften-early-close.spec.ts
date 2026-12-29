import type { JuniorReply } from '../claude/junior-reply-shared';

import { saysBuying, softenEarlyClose } from './soften-early-close';

const reply = (text: string, sendOrderForm = false): JuniorReply => ({ text, modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm, handoff: 'none', handoffReason: '' });

describe('softenEarlyClose', () => {
  it('opens the talk instead of closing a client who only asked the price', () => {
    const softened = softenEarlyClose({ reply: reply('Вартість 3800 грн💗 Синя залишилась остання 🌸 Оформлюємо її для Вас?'), clientText: 'Підкажіть вартість. Цікавить синій колір' });
    expect(softened.text).toBe('Вартість 3800 грн💗 Синя залишилась остання 🌸 Як Вам ця модель?');
  });

  it('keeps one open question when the reply already has it', () => {
    const softened = softenEarlyClose({ reply: reply('Як Вам така? 🌸 Бажаєте замовити?'), clientText: 'яка ціна?' });
    expect(softened.text).toBe('Як Вам така? 🌸');
  });

  it('lets her close when the client says she is buying, or the order form goes out', () => {
    const closing = reply('Оформлюємо для Вас синю?');
    ['Вітаю, хочу придбати', 'Беру чорну', 'Як замовити?', 'Хочу заказать, а скидки есть?', 'Наложеним можна?', 'а при отриманні є оплата?', 'Є оплата частинами?'].forEach((clientText) => expect(softenEarlyClose({ reply: closing, clientText })).toBe(closing));
    const form = reply('Оформлюємо для Вас?', true);
    expect(softenEarlyClose({ reply: form, clientText: 'так' })).toBe(form);
  });

  it('does not ask how she likes a bag she has just praised (2026-12-28)', () => {
    const text = 'Відправляємо Новою поштою 💗 Оформлюємо кремовий клатч для Вас?';
    expect(softenEarlyClose({ reply: reply(text), clientText: '', lastClientText: 'Кремовий гарний, які умови доставки?' }).text).toBe('Відправляємо Новою поштою 💗 Можливо, маєте ще запитання?');
  });

  it('does not send the order form to a client who only likes the bag (2026-12-28)', () => {
    const written = reply('Чудовий вибір 🖤 Оформлюємо замовлення 🌸', true);
    expect(softenEarlyClose({ reply: written, clientText: 'Мені чорна подобається', lastClientText: 'Мені чорна подобається' })).toMatchObject({ sendOrderForm: false, text: 'Чудовий вибір 🖤 Можливо, маєте ще запитання?' });
    ['Гарна, давайте, по повній передплаті', 'беру', 'так'].forEach((text) => expect(softenEarlyClose({ reply: written, clientText: text, lastClientText: text }).sendOrderForm).toBe(true));
  });

  it('hears that the bag suits her, but not a question whether it does (2026-12-29)', () => {
    ['добре, а оплата як?', 'яка оплата?', 'Гарно, думаю підходить?', 'мене влаштовує', 'так, подходит'].forEach((text) => expect(saysBuying(text)).toBe(true));
    ['не підходить', 'чи підходить для ноутбука?', 'підходить під А4?'].forEach((text) => expect(saysBuying(text)).toBe(false));
  });

  it('does not take a plain question for a wish to buy', () => {
    ['яка ціна?', 'Доставка за кордон є?', 'я подумаю', 'Можна фото всередині?'].forEach((text) => expect(saysBuying(text)).toBe(false));
  });
});
