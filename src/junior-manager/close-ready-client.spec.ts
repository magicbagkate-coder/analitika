import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';
import type { JuniorReply } from '../claude/junior-reply-shared';

import { closeReadyClient } from './close-ready-client';
import { joinTexts, readConversationTexts } from './conversation-texts';
import { polishReply } from './polish-reply';

const reply = (text: string, rest: Partial<JuniorReply> = {}): JuniorReply => ({ text, offers: [], question: '', modelKey: '8911', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '', ...rest });
const READY = 'Нормально, а відправка коли? / Гарно, думаю підходить? Є оплата при отриманні?';
const close = (written: JuniorReply, clientText = READY, lastClientText = 'Нормально, а відправка коли?', shopTexts: string[] = []): JuniorReply => closeReadyClient({ reply: written, clientText, lastClientText, shopTexts, modelKnown: true });

describe('closeReadyClient', () => {
  it('offers to place the order instead of asking how she likes the bag (owner, 2026-12-29)', () => {
    expect(close(reply('Відправимо завтра, у середу 🌸 Як Вам ця модель?')).text).toBe('Відправимо завтра, у середу 🌸 Оформлюємо замовлення? 🌸');
    expect(close(reply('Решту 1595 грн оплачуєте на пошті 🌸')).text).toBe('Решту 1595 грн оплачуєте на пошті 🌸 Оформлюємо замовлення? 🌸');
    expect(close(reply('Відправимо завтра.', { question: 'Як Вам вона? 🌸' }))).toMatchObject({ text: 'Відправимо завтра. Оформлюємо замовлення? 🌸', question: '' });
  });

  it('keeps her own closing or a question about the colour', () => {
    ['Тож оформлюємо бордовий клатч?', 'Так, звісно 💗 Який колір Вам до душі?'].forEach((text) => expect(close(reply(text)).text).toBe(text));
  });

  it('does not offer the order again once the form is out (rehearsal, 2026-12-29)', () => {
    const form = ['📌 ПІБ отримувача\n📌номер телефону'];
    expect(close(reply('Потрібна лише передплата 200 грн 🌸 Оформлюємо замовлення?'), 'давайте, при отриманні', 'давайте, при отриманні', form).text).toBe('Потрібна лише передплата 200 грн 🌸');
    expect(close(reply('Чекаю на дані 🌸'), READY, 'при отриманні', form).text).toBe('Чекаю на дані 🌸');
  });

  it('words the second offer differently and does not make a third (owner, 2026-12-29)', () => {
    const first = ['Решту оплачуєте на пошті 🌸 Оформлюємо замовлення?'];
    const written = reply('Відправимо завтра 🌸 Оформлюємо замовлення на бордовий клатч?');
    expect(close(written, READY, 'а відправка коли?', first).text).toBe('Відправимо завтра 🌸 Надіслати Вам анкету для замовлення? 🌸');
    expect(close(written, READY, 'а відправка коли?', [...first, 'Надіслати Вам анкету для замовлення? 🌸']).text).toBe('Відправимо завтра 🌸');
  });

  it('does not send the form twice unless she asks for it', () => {
    const form = ['📌 ПІБ отримувача'];
    const again = reply('Добре, оплата при отриманні 💗 Оформлюємо замовлення 🌸', { sendOrderForm: true });
    expect(close(again, READY, 'при отриманні хочу, а довго їде?', form)).toMatchObject({ sendOrderForm: false, text: 'Добре, оплата при отриманні 💗 Чекаю на Ваші дані для замовлення 🌸' });
    expect(close(again, READY, 'надішліть анкету ще раз', form)).toBe(again);
  });

  it('does not press one who hesitates, only asks, or looks at new bags', () => {
    const text = 'Звісно 🌸 Як Вам ця модель?';
    expect(close(reply(text), `я подумаю / ${READY}`, 'я подумаю').text).toBe(text);
    expect(close(reply(text), 'яка ціна?', 'яка ціна?').text).toBe(text);
    expect(close(reply(text), `є сірий? / а розмір? / який матеріал? / ${READY}`, 'є сірий?').text).toBe(text);
    const offering = reply(text, { offers: [{ text: 'Клатч', article: '1', colour: '' }] });
    expect(close(offering)).toBe(offering);
  });

  it('does not lose «при  отриманні» with two spaces on the way (2026-12-29)', () => {
    const message = (text: string): ChatMessage => ({ id: text, text, sentBy: '7', createdAt: '2026-12-29T10:00:00Z', messageType: 'text' }) as unknown as ChatMessage;
    const messages = [message('Нормально, а відправка коли?'), message('Є оплата при  отриманні?')];
    const written = reply('Доставка зазвичай 1-2 дні 💗\nТож оформлюємо бордовий клатч за 1795 грн?');
    const polished = polishReply({ written, candidate: null, modelKnown: true, offeredKeys: ['8911'], said: readConversationTexts(messages, '7'), lastClientText: joinTexts(messages.slice(0, 1)) });

    expect(polished.reply.text).toContain('оформлюємо бордовий клатч за 1795 грн?');
  });
});
