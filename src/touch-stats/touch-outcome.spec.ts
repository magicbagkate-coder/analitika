import { findTouchOutcome, needsOutcomeCheck } from './touch-outcome';
import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

const TOUCHED_AT = new Date('2026-11-27T10:00:00Z');
const SHOP = 'shop';
const CLIENT = 'client';
const HOUR_MS = 60 * 60 * 1000;

function message(params: { hoursAfter: number; sentBy: string; text?: string; managerName?: string; messageType?: string }): ChatMessage {
  const createdAt = new Date(TOUCHED_AT.getTime() + params.hoursAfter * HOUR_MS).toISOString();
  return { id: createdAt, sentBy: params.sentBy, managerName: params.managerName, text: params.text ?? 'x', createdAt, isViewedByUser: true, messageType: params.messageType ?? 'text' };
}

const TOUCH_MESSAGE = message({ hoursAfter: 0, sentBy: SHOP, text: 'Знайшла для Вас відеоогляд' });

describe('findTouchOutcome', () => {
  it('finds the first client answer and the receipt she sent after the payment details', () => {
    const messages = [
      message({ hoursAfter: 52, sentBy: SHOP, managerName: 'Аліна', text: 'Дякуємо за оплату' }),
      message({ hoursAfter: 51, sentBy: CLIENT, text: '', messageType: 'image' }),
      message({ hoursAfter: 50, sentBy: SHOP, managerName: 'Аліна', text: 'UA863052990000026003011713438' }),
      message({ hoursAfter: 49, sentBy: SHOP, managerName: 'Аліна', text: 'Надсилаю реквізити' }),
      message({ hoursAfter: 48, sentBy: CLIENT, text: 'Можна замовити' }),
      TOUCH_MESSAGE,
    ];
    const outcome = findTouchOutcome({ messages, touchedAt: TOUCHED_AT });

    expect(outcome.repliedAt?.getTime()).toBe(TOUCHED_AT.getTime() + 48 * HOUR_MS);
    expect(outcome.orderedAt?.getTime()).toBe(TOUCHED_AT.getTime() + 51 * HOUR_MS);
  });

  it('is no order without the payment details, with a picture sent before them, or with a manager picture', () => {
    const noDetails = [message({ hoursAfter: 5, sentBy: CLIENT, text: '', messageType: 'image' }), message({ hoursAfter: 3, sentBy: SHOP, managerName: 'Аліна', text: 'додано ТТН' }), TOUCH_MESSAGE];
    const pictureBefore = [
      message({ hoursAfter: 5, sentBy: SHOP, managerName: 'Аліна', text: 'Реквізити: UA863052990000026003011713438' }),
      message({ hoursAfter: 4, sentBy: CLIENT, text: '', messageType: 'image' }),
      message({ hoursAfter: 3, sentBy: SHOP, managerName: 'Аліна', text: '', messageType: 'image' }),
      TOUCH_MESSAGE,
    ];
    expect(findTouchOutcome({ messages: noDetails, touchedAt: TOUCHED_AT }).orderedAt).toBeNull();
    expect(findTouchOutcome({ messages: pictureBefore, touchedAt: TOUCHED_AT }).orderedAt).toBeNull();
  });

  it('does not take the touch itself, the bot price button or a manager for the client', () => {
    const messages = [
      message({ hoursAfter: 3, sentBy: SHOP, managerName: 'Аліна' }),
      message({ hoursAfter: 2, sentBy: CLIENT, text: 'дізнатись ціну' }),
      message({ hoursAfter: 1, sentBy: SHOP, text: 'Вітаю💛 Вартість 2950 грн' }),
      TOUCH_MESSAGE,
    ];
    expect(findTouchOutcome({ messages, touchedAt: TOUCHED_AT })).toEqual({ repliedAt: null, orderedAt: null });
  });

  it('does not count a receipt that came more than 7 days after the touch, nor anything before it', () => {
    const messages = [
      message({ hoursAfter: 8 * 24, sentBy: CLIENT, text: '', messageType: 'image' }),
      message({ hoursAfter: 8 * 24 - 1, sentBy: SHOP, managerName: 'Аліна', text: 'реквізити' }),
      TOUCH_MESSAGE,
      message({ hoursAfter: -5, sentBy: CLIENT }),
    ];
    expect(findTouchOutcome({ messages, touchedAt: TOUCHED_AT })).toEqual({ repliedAt: null, orderedAt: null });
  });
});

describe('needsOutcomeCheck', () => {
  const WEEK_MS = 7 * 24 * HOUR_MS;

  it('checks a touch never checked, and again while its week is open', () => {
    expect(needsOutcomeCheck({ touchedAt: TOUCHED_AT, orderedAt: null, outcomeCheckedAt: null })).toBe(true);
    expect(needsOutcomeCheck({ touchedAt: TOUCHED_AT, orderedAt: null, outcomeCheckedAt: new Date(TOUCHED_AT.getTime() + HOUR_MS) })).toBe(true);
  });

  it('stops once there is an order or the week was checked after it closed', () => {
    expect(needsOutcomeCheck({ touchedAt: TOUCHED_AT, orderedAt: new Date(), outcomeCheckedAt: null })).toBe(false);
    expect(needsOutcomeCheck({ touchedAt: TOUCHED_AT, orderedAt: null, outcomeCheckedAt: new Date(TOUCHED_AT.getTime() + WEEK_MS + HOUR_MS) })).toBe(false);
  });
});
