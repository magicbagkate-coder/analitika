import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';

type MemoEntry = { state: string; recheckAt: number | null };

/**
 * Remembers the chats whose last look settled them (2026-12-19, Sitniks rate limit): such a chat is not read again
 * until its list entry changes (a new message or tag), or until `recheckAt` when time alone can make it due.
 */
export class ChatReadMemo {
  private readonly entries = new Map<string, MemoEntry>();

  /** True when the chat has not changed since it was settled and its recheck time has not come. */
  isSettled(chat: ChatListItem, now: number): boolean {
    const entry = this.entries.get(chat.id);
    if (!entry || entry.state !== stateOf(chat)) return false;
    return entry.recheckAt === null || now < entry.recheckAt;
  }

  /** `recheckAt` null: nothing but a change of the chat can make it due. */
  settle(chat: ChatListItem, recheckAt: number | null = null): void {
    this.entries.set(chat.id, { state: stateOf(chat), recheckAt });
  }

  forget(chat: ChatListItem): void {
    this.entries.delete(chat.id);
  }
}

function stateOf(chat: ChatListItem): string {
  return `${chat.lastMessageCreatedAt}|${chat.tags.join(',')}`;
}
