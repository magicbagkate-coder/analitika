import type { ChatListItem, ListChatsParams } from '../sitniks-chat-list/sitniks-chat-list.types';
import type { SitniksChatListService } from '../sitniks-chat-list/sitniks-chat-list.service';

import { JuniorChatFeed } from './junior-chat-feed';
import { FULL_LIST_EVERY_MS } from './junior-manager.constants';

const START = Date.parse('2026-12-28T10:00:00.000Z');
const chat = (id: string, secondsAgo: number, tags: string[] = []): ChatListItem => ({ id, status: 'Новий', tags, userName: id, lastMessageCreatedAt: new Date(START - secondsAgo * 1000).toISOString() });
const idsOf = (chats: ChatListItem[]): string[] => chats.map((item) => item.id);

function createFeed(first: ChatListItem[]) {
  const listChats = jest.fn(async (_params: ListChatsParams) => ({ data: first, count: first.length }));
  const answerWith = (data: ChatListItem[]): void => void listChats.mockResolvedValue({ data, count: data.length });
  return { feed: new JuniorChatFeed({ listChats } as unknown as SitniksChatListService, 'Новий'), listChats, answerWith };
}

describe('JuniorChatFeed', () => {
  it('reads the whole list once and then asks only for chats with new messages', async () => {
    const { feed, listChats, answerWith } = createFeed([chat('a', 50), chat('b', 90)]);
    await feed.refresh(START);
    answerWith([]);
    await feed.refresh(START + 8000);

    expect(listChats.mock.calls[1][0].startDate).toBe(new Date(START - 60_000).toISOString());
    expect(idsOf(feed.due(START + 8000))).toEqual(['b', 'a']);
  });

  it('puts clients who write now before the old quiet chats', async () => {
    const { feed } = createFeed([chat('old', 7200), chat('new', 20), chat('earlier', 200)]);
    await feed.refresh(START);

    expect(idsOf(feed.due(START))).toEqual(['earlier', 'new', 'old']);
  });

  it('wakes a settled chat on a new message or another tag', async () => {
    const { feed, answerWith } = createFeed([chat('a', 50), chat('b', 90, ['заказ'])]);
    await feed.refresh(START);
    feed.due(START).forEach((item) => feed.settle(item));
    expect(feed.due(START)).toEqual([]);

    answerWith([chat('a', -5)]);
    await feed.refresh(START + 8000);
    expect(idsOf(feed.due(START + 8000))).toEqual(['a']);

    answerWith([chat('b', 90)]);
    await feed.refresh(START + FULL_LIST_EVERY_MS);
    expect(idsOf(feed.due(START + FULL_LIST_EVERY_MS))).toEqual(['b']);
  });

  it('lets a client finish typing, unless she writes again', async () => {
    const { feed, answerWith } = createFeed([chat('a', 5)]);
    await feed.refresh(START);
    feed.lookAgainAt(chat('a', 5), START + 20_000);
    expect(feed.due(START + 8000)).toEqual([]);
    expect(idsOf(feed.due(START + 20_000))).toEqual(['a']);

    answerWith([chat('a', -7)]);
    await feed.refresh(START + 8000);
    expect(idsOf(feed.due(START + 8000))).toEqual(['a']);
  });
});
