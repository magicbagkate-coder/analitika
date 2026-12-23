import { TouchCloserService } from './touch-closer.service';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';

// "Now" is 11:00 Kyiv on 25.11.2026: today started at 24.11 22:00Z.
const NOW = new Date('2026-11-25T09:00:00.000Z');

function chat(lastMessageCreatedAt: string, status = 'Вибір товару'): ChatListItem {
  return { id: 'c1', status, tags: [], lastMessageCreatedAt, userName: 'Іра' };
}

function build() {
  const status = { changeStatus: jest.fn().mockResolvedValue(undefined) };
  return { status, service: new TouchCloserService({ getTouchClosedStatus: () => 'Завершено' } as never, status as never) };
}

describe('TouchCloserService', () => {
  beforeEach(() => jest.useFakeTimers({ now: NOW }));
  afterEach(() => jest.useRealTimers());

  it('closes a chat whose last message came in the evening of the previous day', async () => {
    const { service, status } = build();
    expect(await service.closeAfterTouch(chat('2026-11-24T20:40:00.000Z'))).toBe('closed'); // 22:40 yesterday
    expect(await service.closeAfterTouch(chat('2026-11-24T21:59:00.000Z'))).toBe('closed'); // 23:59 yesterday
    expect(status.changeStatus).toHaveBeenCalledWith({ chatId: 'c1', status: 'Завершено' });
  });

  it('keeps a chat with a message of today, night included', async () => {
    const { service, status } = build();
    expect(await service.closeAfterTouch(chat('2026-11-24T22:00:00.000Z'))).toBe('kept'); // 00:00 today
    expect(status.changeStatus).not.toHaveBeenCalled();
  });

  it('never closes a chat of the test status', async () => {
    const { service, status } = build();
    expect(await service.closeAfterTouch(chat('2026-11-24T20:40:00.000Z', 'ТЕСТ КАТЯ'))).toBe('kept');
    expect(status.changeStatus).not.toHaveBeenCalled();
  });

  it('reports a refusal of Sitniks instead of throwing', async () => {
    const { service, status } = build();
    status.changeStatus.mockRejectedValueOnce(new Error('boom'));
    expect(await service.closeAfterTouch(chat('2026-11-24T20:40:00.000Z'))).toBe('failed');
  });
});
