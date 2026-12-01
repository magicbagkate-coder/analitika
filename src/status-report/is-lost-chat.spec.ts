import { isLostChat } from './is-lost-chat';
import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

const NOW = Date.parse('2026-12-01T14:00:00Z');
const ACCOUNT = 'shop';
const CLIENT = 'client';

function message(params: { minutesAgo: number; sentBy: string; managerName?: string }): ChatMessage {
  return { id: String(params.minutesAgo), sentBy: params.sentBy, managerName: params.managerName, text: 'x', createdAt: new Date(NOW - params.minutesAgo * 60000).toISOString(), isViewedByUser: true };
}

describe('isLostChat', () => {
  it('is lost when the client wrote last and nobody answered for over 20 minutes', () => {
    const messages = [message({ minutesAgo: 30, sentBy: CLIENT }), message({ minutesAgo: 60, sentBy: ACCOUNT, managerName: 'Катя' })];
    expect(isLostChat({ messages, nowMs: NOW })).toBe(true);
  });

  it('is not lost when the client wrote only 5 minutes ago', () => {
    expect(isLostChat({ messages: [message({ minutesAgo: 5, sentBy: CLIENT })], nowMs: NOW })).toBe(false);
  });

  it('is not lost when the touch bot wrote last after a manager question', () => {
    const messages = [
      message({ minutesAgo: 120, sentBy: ACCOUNT }),
      message({ minutesAgo: 200, sentBy: ACCOUNT, managerName: 'Катя' }),
    ];
    expect(isLostChat({ messages, nowMs: NOW })).toBe(false);
  });

  it('is still lost when the bot spoke after a client message that nobody answered', () => {
    const messages = [message({ minutesAgo: 40, sentBy: ACCOUNT }), message({ minutesAgo: 90, sentBy: CLIENT }), message({ minutesAgo: 200, sentBy: ACCOUNT, managerName: 'Катя' })];
    expect(isLostChat({ messages, nowMs: NOW })).toBe(true);
  });

  it('is not lost when a manager wrote last', () => {
    expect(isLostChat({ messages: [message({ minutesAgo: 90, sentBy: ACCOUNT, managerName: 'Катя' })], nowMs: NOW })).toBe(false);
  });
});
