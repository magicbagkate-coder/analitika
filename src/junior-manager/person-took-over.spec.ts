import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

import { GREETING_TEXT, NEEDS_MANAGER_TAG, ORDER_TAG } from './junior-manager.constants';
import { personTookOver } from './person-took-over';

const message = (text: string, managerName?: string): ChatMessage => ({ id: text, sentBy: 'shop', managerName, text, createdAt: '2026-12-28T10:00:00Z', isViewedByUser: true });

describe('personTookOver', () => {
  it('lets Alina go on after she called a manager who has not written yet', () => {
    expect(personTookOver({ tags: [NEEDS_MANAGER_TAG], messagesNewestFirst: [message('а така є?'), message(GREETING_TEXT)] })).toBe(false);
  });

  it('keeps Alina out once a manager has written in this conversation', () => {
    expect(personTookOver({ tags: [NEEDS_MANAGER_TAG], messagesNewestFirst: [message('дякую'), message('Ось фото', 'Ольга'), message(GREETING_TEXT)] })).toBe(true);
  });

  it('does not count a manager from before her greeting', () => {
    expect(personTookOver({ tags: [NEEDS_MANAGER_TAG], messagesNewestFirst: [message('а така є?'), message(GREETING_TEXT), message('Відправили', 'Ольга')] })).toBe(false);
  });

  it('leaves an order to the senior manager, and an untagged chat to Alina', () => {
    expect(personTookOver({ tags: [ORDER_TAG], messagesNewestFirst: [message('дякую')] })).toBe(true);
    expect(personTookOver({ tags: ['НБ'], messagesNewestFirst: [message('Ось фото', 'Ольга')] })).toBe(false);
  });
});
