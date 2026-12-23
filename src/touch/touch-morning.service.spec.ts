import { TouchCloserService } from './touch-closer.service';
import { TouchMorningService } from './touch-morning.service';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';

// "Now" is 08:05 Kyiv on 25.11.2026 (06:05Z): the cutoff is 22:00 Kyiv on 24.11 = 20:00Z.
const NOW = new Date('2026-11-25T06:05:00.000Z');

function chat(id: string, lastMessageAt: string, status = 'Вибір товару'): ChatListItem {
  return { id, status, tags: [], lastMessageCreatedAt: lastMessageAt, userName: id };
}

function build(params: { chats: ChatListItem[]; mode: 'live' | 'dry-run'; processResult?: object; statuses?: string[] }) {
  const inStatus = (status: string): ChatListItem[] => params.chats.filter((item) => item.status === status);
  const list = { listChats: jest.fn().mockImplementation(({ status }: { status: string }) => Promise.resolve({ data: inStatus(status), count: inStatus(status).length })) };
  const status = { changeStatus: jest.fn().mockResolvedValue(undefined) };
  const chatService = { processChat: jest.fn().mockResolvedValue({ hasUnansweredTouch: false, touched: false, noArticle: false, noVideo: [], skipped: null, ...params.processResult }) };
  const telegram = { sendOwnerMessage: jest.fn().mockResolvedValue(undefined) };
  const config = { getTouchMode: () => params.mode, getTouchTargetStatuses: () => params.statuses ?? ['Вибір товару'], getTouchClosedStatus: () => 'Завершено' };
  const ownerBot = { sendWithButtons: jest.fn().mockResolvedValue(1) };
  const egress = { hasOwnLimit: () => false };
  const service = new TouchMorningService(config as never, list as never, status as never, chatService as never, telegram as never, ownerBot as never, egress as never, new TouchCloserService(config as never, status as never));
  return { service, status, chatService, telegram };
}

describe('TouchMorningService', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['setTimeout', 'setImmediate', 'nextTick'] });
  });
  afterEach(() => jest.useRealTimers());

  it('closes chats whose last message came before 22:00 and keeps the later ones', async () => {
    const { service, status, chatService } = build({
      mode: 'live',
      chats: [chat('old', '2026-11-24T19:59:00.000Z'), chat('late', '2026-11-24T20:30:00.000Z')],
    });
    await service.runMorningPass();

    expect(status.changeStatus).toHaveBeenCalledTimes(1);
    expect(status.changeStatus).toHaveBeenCalledWith({ chatId: 'old', status: 'Завершено' });
    expect(chatService.processChat).toHaveBeenCalledTimes(1);
    expect(chatService.processChat).toHaveBeenCalledWith({ chat: expect.objectContaining({ id: 'late' }), pass: 'morning' });
  });

  it('also closes a late chat whose touch already went out and was not answered', async () => {
    const { service, status } = build({ mode: 'live', chats: [chat('late', '2026-11-24T21:00:00.000Z')], processResult: { hasUnansweredTouch: true } });
    await service.runMorningPass();
    expect(status.changeStatus).toHaveBeenCalledWith({ chatId: 'late', status: 'Завершено' });
  });

  it('closes a late chat right after its morning touch went out, and keeps it when the touch did not', async () => {
    const late = [chat('late', '2026-11-24T21:00:00.000Z')];
    const sent = build({ mode: 'live', chats: late, processResult: { touched: true, sent: true } });
    await sent.service.runMorningPass();
    expect(sent.status.changeStatus).toHaveBeenCalledTimes(1);
    expect(sent.telegram.sendOwnerMessage).toHaveBeenCalledWith(expect.stringContaining('закрыто: 1'));

    const failed = build({ mode: 'live', chats: late, processResult: { touched: true, sent: false } });
    await failed.service.runMorningPass();
    expect(failed.status.changeStatus).not.toHaveBeenCalled();
  });

  it('closes every new-bot chat from the previous days, keeps today\'s and never touches them', async () => {
    // Today in Kyiv starts at 24.11 22:00Z: 21:00Z is still yesterday (23:00 Kyiv), 22:30Z is already today.
    const { service, status, chatService } = build({
      mode: 'live',
      statuses: ['Новий БОТ'],
      chats: [chat('old', '2026-11-24T10:00:00.000Z', 'Новий БОТ'), chat('late', '2026-11-24T21:00:00.000Z', 'Новий БОТ'), chat('today', '2026-11-24T22:30:00.000Z', 'Новий БОТ')],
      processResult: { hasUnansweredTouch: true },
    });
    await service.runMorningPass();

    expect(status.changeStatus).toHaveBeenCalledTimes(2);
    expect(status.changeStatus).toHaveBeenCalledWith({ chatId: 'old', status: 'Завершено' });
    expect(status.changeStatus).toHaveBeenCalledWith({ chatId: 'late', status: 'Завершено' });
    expect(chatService.processChat).not.toHaveBeenCalled();
  });

  it('closes the Facebook chats from the previous days without touching them, though it is not a touch status', async () => {
    const { service, status, chatService } = build({
      mode: 'live',
      chats: [chat('fb-old', '2026-11-24T21:00:00.000Z', 'Фейсбук'), chat('fb-today', '2026-11-24T22:30:00.000Z', 'Фейсбук')],
    });
    await service.runMorningPass();

    expect(status.changeStatus).toHaveBeenCalledTimes(1);
    expect(status.changeStatus).toHaveBeenCalledWith({ chatId: 'fb-old', status: 'Завершено' });
    expect(chatService.processChat).not.toHaveBeenCalled();
  });

  it('changes nothing in a dry run and only reports the numbers', async () => {
    const { service, status, telegram } = build({ mode: 'dry-run', chats: [chat('old', '2026-11-24T10:00:00.000Z')] });
    await service.runMorningPass();

    expect(status.changeStatus).not.toHaveBeenCalled();
    expect(telegram.sendOwnerMessage).toHaveBeenCalledWith(expect.stringContaining('Проба'));
  });

  it('counts a chat that could not be closed instead of stopping', async () => {
    const { service, status, telegram } = build({ mode: 'live', chats: [chat('a', '2026-11-24T10:00:00.000Z'), chat('b', '2026-11-24T11:00:00.000Z')] });
    status.changeStatus.mockRejectedValueOnce(new Error('boom'));
    await service.runMorningPass();

    expect(status.changeStatus).toHaveBeenCalledTimes(2);
    expect(telegram.sendOwnerMessage).toHaveBeenCalledWith(expect.stringContaining('ошибок: 1'));
  });
});
