import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

import { findPendingTurn } from './pending-client-turn';

const NOW = new Date('2026-12-10T12:00:00.000Z');
const CLIENT = '111';
const FRESH = 12 * 60 * 60 * 1000;

function message(params: { id: string; minutesAgo: number; fromClient: boolean; text?: string }): ChatMessage {
  return {
    id: params.id,
    sentBy: params.fromClient ? CLIENT : '999',
    managerName: params.fromClient ? undefined : 'Аліна',
    text: params.text ?? '',
    createdAt: new Date(NOW.getTime() - params.minutesAgo * 60_000).toISOString(),
    isViewedByUser: true,
  };
}

describe('findPendingTurn', () => {
  it('returns every client message since the shop spoke, oldest first', () => {
    const turn = findPendingTurn({
      clientId: CLIENT,
      now: NOW,
      greetingFreshMs: FRESH,
      messagesNewestFirst: [message({ id: 'c2', minutesAgo: 2, fromClient: true }), message({ id: 'c1', minutesAgo: 3, fromClient: true }), message({ id: 's1', minutesAgo: 10, fromClient: false, text: 'Мене звати Аліна' })],
    });

    expect(turn).toEqual({ due: true, greeted: true, helloPending: false, clientMessages: [expect.objectContaining({ id: 'c1' }), expect.objectContaining({ id: 'c2' })] });
  });

  it('waits while the client may still be typing, but already tells whether she was greeted (the greeting must not wait)', () => {
    const turn = findPendingTurn({ clientId: CLIENT, now: NOW, greetingFreshMs: FRESH, messagesNewestFirst: [message({ id: 'c1', minutesAgo: 0.2, fromClient: true })] });
    expect(turn).toEqual({ due: false, reason: 'client-typing', dueInMs: 13_000, greeted: false, helloPending: false, clientMessages: [expect.objectContaining({ id: 'c1' })] });
  });

  it('keeps one conversation while she sends new screenshots without a new hello (owner, 2026-12-16)', () => {
    const photo = { ...message({ id: 'c3', minutesAgo: 2, fromClient: true, text: '' }), messageType: 'image' } as ChatMessage;
    const turn = findPendingTurn({ clientId: CLIENT, now: NOW, greetingFreshMs: FRESH, messagesNewestFirst: [photo, message({ id: 's2', minutesAgo: 5, fromClient: false, text: 'Це рюкзак Himawari' }), message({ id: 's1', minutesAgo: 9, fromClient: false, text: 'Мене звати Аліна' }), message({ id: 'c1', minutesAgo: 10, fromClient: true, text: 'Добрий день' })] });
    expect(turn).toMatchObject({ due: true, greeted: true, helloPending: false });
  });

  it('starts a new conversation when she says hello again after the greeting', () => {
    const turn = findPendingTurn({ clientId: CLIENT, now: NOW, greetingFreshMs: FRESH, messagesNewestFirst: [message({ id: 'c2', minutesAgo: 2, fromClient: true, text: 'Доброго дня! Скільки коштує?' }), message({ id: 's2', minutesAgo: 5, fromClient: false, text: 'Це рюкзак' }), message({ id: 's1', minutesAgo: 9, fromClient: false, text: 'Мене звати Аліна' })] });
    expect(turn).toMatchObject({ due: true, greeted: true, helloPending: true });
  });

  it('does not take a hello the greeting already answered for a new one', () => {
    const turn = findPendingTurn({ clientId: CLIENT, now: NOW, greetingFreshMs: FRESH, messagesNewestFirst: [message({ id: 's1', minutesAgo: 0.1, fromClient: false, text: 'Мене звати Аліна' }), message({ id: 'c1', minutesAgo: 0.3, fromClient: true, text: 'Привіт' })] });
    expect(turn).toMatchObject({ due: false, reason: 'client-typing', greeted: true, helloPending: false });
  });

  it('does nothing when the shop spoke last or the Meta window is closed', () => {
    expect(findPendingTurn({ clientId: CLIENT, now: NOW, greetingFreshMs: FRESH, messagesNewestFirst: [message({ id: 's1', minutesAgo: 5, fromClient: false })] })).toEqual({ due: false, reason: 'shop-spoke-last' });
    expect(findPendingTurn({ clientId: CLIENT, now: NOW, greetingFreshMs: FRESH, messagesNewestFirst: [message({ id: 'c1', minutesAgo: 22 * 60, fromClient: true })] })).toEqual({ due: false, reason: 'window-closed' });
  });

  it('greets again when her greeting is from an earlier conversation (over 12 hours ago)', () => {
    const turn = findPendingTurn({ clientId: CLIENT, now: NOW, greetingFreshMs: FRESH, messagesNewestFirst: [message({ id: 'c1', minutesAgo: 1, fromClient: true }), message({ id: 's1', minutesAgo: 13 * 60, fromClient: false, text: 'Мене звати Аліна' })] });
    expect(turn).toMatchObject({ due: true, greeted: false });
  });

  it('does not take the greeting or «Хвилинку» for an answer: a failed answer is retried', () => {
    const turn = findPendingTurn({
      clientId: CLIENT,
      now: NOW,
      greetingFreshMs: FRESH,
      messagesNewestFirst: [message({ id: 's2', minutesAgo: 1, fromClient: false, text: 'Хвилинку, дивлюсь для Вас 🌸' }), message({ id: 's1', minutesAgo: 1.5, fromClient: false, text: 'Мене звати Аліна' }), message({ id: 'c1', minutesAgo: 2, fromClient: true, text: 'яка вартість?' })],
    });
    expect(turn).toMatchObject({ due: true, greeted: true, clientMessages: [expect.objectContaining({ id: 'c1' })] });
  });

  it('marks a chat never greeted by Alina', () => {
    const turn = findPendingTurn({ clientId: CLIENT, now: NOW, greetingFreshMs: FRESH, messagesNewestFirst: [message({ id: 'c1', minutesAgo: 1, fromClient: true })] });
    expect(turn).toMatchObject({ due: true, greeted: false });
  });

  it('waits less when her request is already clear', () => {
    const look = (text: string) => findPendingTurn({ clientId: CLIENT, now: NOW, greetingFreshMs: FRESH, messagesNewestFirst: [message({ id: 'c1', minutesAgo: 0.2, fromClient: true, text })] });

    expect(look('Скільки коштує?')).toMatchObject({ due: true });
    expect(look('Добрий день')).toMatchObject({ due: false, dueInMs: 13_000 });
  });

  it('does not start waiting over because of «))» after her words (2026-12-28)', () => {
    const turn = findPendingTurn({ clientId: CLIENT, now: NOW, greetingFreshMs: FRESH, messagesNewestFirst: [message({ id: 'c2', minutesAgo: 0.05, fromClient: true, text: '))' }), message({ id: 'c1', minutesAgo: 0.2, fromClient: true, text: 'Мені світлий подобається?' })] });
    expect(turn).toMatchObject({ due: true });
  });

  describe('when she writes while the answer is still going out (2026-12-30)', () => {
    const shop = (id: string, minutesAgo: number, managerName?: string): ChatMessage => ({ ...message({ id, minutesAgo, fromClient: false, text: 'Шоколадна сумочка' }), managerName });
    const missed = message({ id: 'c2', minutesAgo: 2, fromClient: true, text: 'а чорне що є?' });
    const answered = message({ id: 'c1', minutesAgo: 5, fromClient: true, text: 'не дуже' });
    const look = (messagesNewestFirst: ChatMessage[], answeredId?: string) => findPendingTurn({ clientId: CLIENT, now: NOW, greetingFreshMs: FRESH, messagesNewestFirst, answeredId });

    it('still answers her question, though the shop spoke after it', () => {
      expect(look([shop('s3', 1), missed, shop('s2', 3), answered], 'c1')).toMatchObject({ due: true, clientMessages: [{ id: 'c2' }] });
    });

    it('does not answer it twice', () => {
      expect(look([shop('s3', 1), missed, shop('s2', 3), answered], 'c2')).toEqual({ due: false, reason: 'shop-spoke-last' });
      expect(look([shop('s3', 1), missed, shop('s2', 3), answered])).toEqual({ due: false, reason: 'shop-spoke-last' });
    });

    it('leaves it when a manager has written after it', () => {
      expect(look([shop('s3', 1, 'Оля'), missed, shop('s2', 3), answered], 'c1')).toEqual({ due: false, reason: 'shop-spoke-last' });
    });
  });
});
