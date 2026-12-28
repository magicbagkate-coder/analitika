import type { JuniorReply } from '../claude/junior-reply-shared';

import { answerUnknownPhoto } from './answer-unknown-photo';

const REPLY: JuniorReply = { text: 'Показую 🌸', offers: [{ text: 'Клатч', article: 'PE2803L', colour: 'COFFEE' }], question: '', modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
const ASKING: JuniorReply = { ...REPLY, offers: [], text: 'Дякую за фото 🌸 Підкажіть, будь ласка, назву або ціну з допису, щоб я одразу перевірила наявність 💗' };
const answer = (reply: JuniorReply, clientText: string, rest: { photoUnresolved?: boolean; shopTexts?: string[] } = {}): JuniorReply => answerUnknownPhoto({ reply, clientText, photoUnresolved: rest.photoUnresolved ?? true, shopTexts: rest.shopTexts ?? [] });

describe('answerUnknownPhoto', () => {
  it('does not ask for the name or the price of the bag on her photo', () => {
    expect(answer(ASKING, 'а така є?')).toMatchObject({ text: expect.stringContaining('саме цієї моделі'), handoff: 'manager' });
  });

  it('does not show another bag instead of the one on her photo', () => {
    expect(answer(REPLY, "Дівчата я не пам'ятаю")).toMatchObject({ offers: [], handoff: 'manager' });
  });

  it('keeps her answer and drops only the needless question about the colour', () => {
    const chatty = { ...ASKING, text: 'Нічого страшного 🌸 Уточню для Вас саме цю модель і одразу напишу 💗 Поки підкажіть: який колір чи розмір Вам до душі — підберу схожі варіанти 🥰' };
    const delivery = { ...ASKING, text: 'Доставка Новою поштою 1–3 дні 🌸', question: 'Який колір Вам до душі?' };

    expect(answer(chatty, "Дівчата я не пам'ятаю").text).toBe('Нічого страшного 🌸 Уточню для Вас саме цю модель і одразу напишу 💗');
    expect(answer(delivery, 'а доставка скільки?').text).toMatch(/^Доставка Новою поштою 1–3 дні 🌸 Бачу, яка сумка/);
  });

  it('says it in other words the second time', () => {
    const first = answer(ASKING, 'а така є?').text;

    expect(answer(REPLY, 'ну що там?', { shopTexts: [first] }).text).not.toBe(first);
  });

  it.each(['а схожі є?', 'покажіть щось подібне', 'може інша є', 'что посоветуете?'])('shows other bags when she asks for them: %s', (text) => {
    expect(answer(REPLY, text)).toBe(REPLY);
  });

  it('leaves everything else alone', () => {
    const plain = { ...REPLY, offers: [], text: 'Так, відправляємо Новою поштою 🌸' };

    expect(answer(plain, 'а доставка яка?')).toBe(plain);
    expect(answer(REPLY, 'потрібна сумка', { photoUnresolved: false })).toBe(REPLY);
  });
});
