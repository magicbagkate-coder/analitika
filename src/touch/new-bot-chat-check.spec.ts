import { checkNewBotChat } from './new-bot-chat-check';
import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

const NOW = new Date('2026-12-03T10:00:00Z');
const CLIENT = 'client-1';
const SHOP = 'shop-page';

function message(params: { minutesAgo: number; sentBy: string; text: string; managerName?: string }): ChatMessage {
  return { id: `m${params.minutesAgo}`, sentBy: params.sentBy, managerName: params.managerName, text: params.text, createdAt: new Date(NOW.getTime() - params.minutesAgo * 60_000).toISOString(), isViewedByUser: true };
}

const tap = message({ minutesAgo: 120, sentBy: CLIENT, text: 'дізнатись ціну' });
const price = message({ minutesAgo: 119, sentBy: SHOP, text: 'Вітаю💛 Сумка з натуральної шкіри. Вартість 2600 грн.' });
const check = (messagesOldestFirst: ChatMessage[]) => checkNewBotChat({ messagesNewestFirst: [...messagesOldestFirst].reverse(), clientId: CLIENT, now: NOW });

describe('checkNewBotChat', () => {
  it('is due when the price has waited an hour and nobody wrote since', () => {
    expect(check([tap, price])).toEqual({ due: true, priceMessage: price });
  });

  it('waits while the price is younger than an hour', () => {
    const fresh = message({ minutesAgo: 30, sentBy: SHOP, text: 'Вартість 2600 грн' });
    expect(check([tap, fresh])).toEqual({ due: false, reason: 'price-too-fresh' });
  });

  it('leaves a chat where the client answered the price', () => {
    expect(check([tap, price, message({ minutesAgo: 100, sentBy: CLIENT, text: 'Так' })])).toEqual({ due: false, reason: 'client-wrote' });
  });

  it('leaves a chat a manager has joined', () => {
    expect(check([tap, price, message({ minutesAgo: 90, sentBy: SHOP, text: 'Вітаю', managerName: 'Марія' })])).toEqual({ due: false, reason: 'manager-in-chat' });
  });

  it('never takes the client asking the price for the price itself', () => {
    expect(check([message({ minutesAgo: 120, sentBy: CLIENT, text: 'Яка вартість?' })])).toEqual({ due: false, reason: 'no-price' });
  });

  it('leaves a client who wrote too long ago', () => {
    const oldTap = message({ minutesAgo: 22 * 60, sentBy: CLIENT, text: 'дізнатись ціну' });
    const oldPrice = message({ minutesAgo: 22 * 60 - 1, sentBy: SHOP, text: 'Вартість 2600 грн' });
    expect(check([oldTap, oldPrice])).toEqual({ due: false, reason: 'window-closed' });
  });
});
