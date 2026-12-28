import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';
import type { SitniksChatListService } from '../sitniks-chat-list/sitniks-chat-list.service';

import { listChatsInStatus } from '../touch/list-chats-in-status';
import { ANSWER_WINDOW_MS, FULL_LIST_EVERY_MS, QUICK_LIST_OVERLAP_MS, WAITING_NOW_MS } from './junior-manager.constants';

/** Tags are part of the key: taking a handoff tag off must wake the chat without a new message (2026-12-10). */
const stateOf = (chat: ChatListItem): string => `${chat.lastMessageCreatedAt}|${chat.tags.join(',')}`;

/**
 * Which chats of one status may need Alina now. With a couple of hundred chats in a status, reading the whole list every 8 seconds
 * used up Sitniks' limit on its own (2026-12-28): now it is read whole once in a few minutes, and in between only the chats with new
 * messages are asked for.
 */
export class JuniorChatFeed {
  private readonly chats = new Map<string, ChatListItem>();
  private readonly settledAt = new Map<string, string>();
  private readonly notBefore = new Map<string, number>();
  private fullListAt = 0;
  private quickListAt = 0;

  constructor(private readonly chatListService: SitniksChatListService, private readonly status: string) {}

  async refresh(now: number): Promise<void> {
    const isFull = now - this.fullListAt >= FULL_LIST_EVERY_MS;
    const since = isFull ? now - ANSWER_WINDOW_MS : this.quickListAt - QUICK_LIST_OVERLAP_MS;
    const listed = await listChatsInStatus({ chatListService: this.chatListService, status: this.status, lastMessageAfter: new Date(since) });
    if (isFull) {
      // A chat moved to another status is no longer Alina's.
      this.chats.clear();
      this.fullListAt = now;
    }
    this.quickListAt = now;
    listed.forEach((chat) => this.remember(chat));
  }

  /** Chats waiting for a look: those written in just now, the longest-waiting first, and then the older ones. */
  due(now: number): ChatListItem[] {
    const waiting = [...this.chats.values()]
      .filter((chat) => this.settledAt.get(chat.id) !== stateOf(chat) && (this.notBefore.get(chat.id) ?? 0) <= now)
      .sort((first, second) => first.lastMessageCreatedAt.localeCompare(second.lastMessageCreatedAt));
    const isRecent = (chat: ChatListItem): boolean => now - Date.parse(chat.lastMessageCreatedAt) <= WAITING_NOW_MS;
    return [...waiting.filter(isRecent), ...waiting.filter((chat) => !isRecent(chat))];
  }

  /** Nothing more is due in this chat until a new message or another tag. */
  settle(chat: ChatListItem): void {
    this.settledAt.set(chat.id, stateOf(chat));
    this.notBefore.delete(chat.id);
  }

  lookAgainAt(chat: ChatListItem, time: number): void {
    this.notBefore.set(chat.id, time);
  }

  private remember(chat: ChatListItem): void {
    const known = this.chats.get(chat.id);
    if (known && stateOf(known) !== stateOf(chat)) this.notBefore.delete(chat.id);
    this.chats.set(chat.id, chat);
  }
}
