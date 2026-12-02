import { findTouchOutcome, needsOutcomeCheck } from './touch-outcome';
import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

const TOUCHED_AT = new Date('2026-11-27T10:00:00Z');
const SHOP = 'shop';
const CLIENT = 'client';
const HOUR_MS = 60 * 60 * 1000;

function message(params: { hoursAfter: number; sentBy: string; text?: string; managerName?: string }): ChatMessage {
  const createdAt = new Date(TOUCHED_AT.getTime() + params.hoursAfter * HOUR_MS).toISOString();
  return { id: createdAt, sentBy: params.sentBy, managerName: params.managerName, text: params.text ?? 'x', createdAt, isViewedByUser: true };
}

const TOUCH_MESSAGE = message({ hoursAfter: 0, sentBy: SHOP, text: 'Знайшла для Вас відеоогляд' });

describe('findTouchOutcome', () => {
  it('finds the first client answer and the waybill of an order two days later', () => {
    const messages = [
      message({ hoursAfter: 50, sentBy: SHOP, text: 'Анна, до Вашого замовлення додано ТТН: 2045' }),
      message({ hoursAfter: 49, sentBy: SHOP, managerName: 'Аліна', text: 'Дякуємо' }),
      message({ hoursAfter: 48, sentBy: CLIENT, text: 'Можна замовити' }),
      TOUCH_MESSAGE,
    ];
    const outcome = findTouchOutcome({ messages, touchedAt: TOUCHED_AT });

    expect(outcome.repliedAt?.getTime()).toBe(TOUCHED_AT.getTime() + 48 * HOUR_MS);
    expect(outcome.orderedAt?.getTime()).toBe(TOUCHED_AT.getTime() + 50 * HOUR_MS);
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

  it('does not count an order that came more than 7 days after the touch, nor anything before it', () => {
    const messages = [message({ hoursAfter: 8 * 24, sentBy: SHOP, text: 'додано ТТН' }), TOUCH_MESSAGE, message({ hoursAfter: -5, sentBy: CLIENT })];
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
