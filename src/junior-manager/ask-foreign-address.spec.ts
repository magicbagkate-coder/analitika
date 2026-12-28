import type { JuniorReply } from '../claude/junior-reply-shared';

import { askForeignAddress } from './ask-foreign-address';

const reply = (text: string): JuniorReply => ({ text, offers: [], question: '', modelKey: '2003', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'manager', handoffReason: 'доставка за границу' });
const COST = reply('Так, відправляємо за кордон 🌸 Зараз уточню для Вас вартість доставки 💗');
const ask = (params: { reply?: JuniorReply; clientText: string; shopTexts?: string[] }): JuniorReply => askForeignAddress({ reply: params.reply ?? COST, clientText: params.clientText, lastClientText: params.clientText, shopTexts: params.shopTexts ?? [] });

describe('askForeignAddress', () => {
  it.each(['Доставка за кордон є?', 'Скільки коштує доставка в Польщу?', 'а в Германию отправляете?'])('asks the exact address before calling a manager: %s', (clientText) => {
    expect(ask({ clientText })).toMatchObject({ text: expect.stringContaining('точну адресу'), handoff: 'none', modelKey: '2003' });
  });

  it('calls the manager once the address was asked', () => {
    expect(ask({ clientText: 'Доставка в Польщу / Варшава, вул. Нова 1', shopTexts: ['Напишіть, будь ласка, точну адресу для відправки'] })).toBe(COST);
  });

  it('does not call a manager together with her own question about the address', () => {
    const own = reply('Відправляємо 🌸 Напишіть, будь ласка, точну адресу');

    expect(ask({ reply: own, clientText: 'Доставка в Чехію є?' })).toMatchObject({ text: own.text, handoff: 'none' });
  });

  it('leaves delivery in Ukraine and other answers alone', () => {
    const inUkraine = reply('Термін доставки 1-2 дні Новою поштою 🌸');
    const colour = reply('Ця модель є в чорному 🖤');

    expect(ask({ reply: inUkraine, clientText: 'Скільки йде доставка у Львів?' })).toBe(inUkraine);
    expect(ask({ reply: colour, clientText: 'Живу в Польщі, а чорна є?' })).toBe(colour);
  });
});
