import { ChatReadMemo } from './chat-read-memo';

const CHAT = { id: 'c1', status: 'Новий БОТ', tags: [], lastMessageCreatedAt: '2026-12-19T10:00:00Z', userName: 'Іра' };

describe('ChatReadMemo', () => {
  it('keeps a settled chat settled until it changes', () => {
    const memo = new ChatReadMemo();
    memo.settle(CHAT);
    expect(memo.isSettled(CHAT, 0)).toBe(true);
    expect(memo.isSettled({ ...CHAT, lastMessageCreatedAt: '2026-12-19T11:00:00Z' }, 0)).toBe(false);
    expect(memo.isSettled({ ...CHAT, tags: ['касание 1'] }, 0)).toBe(false);
  });

  it('reads the chat again once its recheck time comes', () => {
    const memo = new ChatReadMemo();
    memo.settle(CHAT, 1000);
    expect(memo.isSettled(CHAT, 999)).toBe(true);
    expect(memo.isSettled(CHAT, 1000)).toBe(false);
  });

  it('reads a chat it never saw', () => {
    expect(new ChatReadMemo().isSettled(CHAT, 0)).toBe(false);
  });
});
