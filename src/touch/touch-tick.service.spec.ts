import { TouchTickService } from './touch-tick.service';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';

function chat(id: string): ChatListItem {
  return { id, status: 'Вибір товару', tags: [], lastMessageCreatedAt: new Date().toISOString(), userName: `client-${id}` };
}

type Result = { settled?: boolean; sent?: boolean; hasUnansweredTouch: boolean; touched: boolean; noArticle: boolean; noVideo: { chatId: string; clientName: string; article: string }[]; skipped: { chatId: string; clientName: string; reason: string; attemptId: string } | null };

const NOTHING: Result = { hasUnansweredTouch: false, touched: false, noArticle: false, noVideo: [], skipped: null };

function build(results: Result[]) {
  const chats = results.map((_, index) => chat(String(index + 1)));
  const list = { listChats: jest.fn().mockResolvedValue({ data: chats, count: chats.length }) };
  const processChat = jest.fn();
  results.forEach((result) => processChat.mockResolvedValueOnce(result));
  const telegram = { sendOwnerMessage: jest.fn().mockResolvedValue(undefined) };
  const config = { getTouchTargetStatuses: () => ['Вибір товару'] };
  const ownerBot = { sendWithButtons: jest.fn().mockResolvedValue(1) };
  const egress = { hasOwnLimit: () => false };
  const closer = { closeAfterTouch: jest.fn().mockResolvedValue('closed') };
  const service = new TouchTickService(config as never, list as never, { processChat } as never, telegram as never, ownerBot as never, egress as never, closer as never);
  return { service, telegram, processChat, ownerBot, closer };
}

describe('TouchTickService', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }));
  afterEach(() => jest.useRealTimers());

  async function runTick(service: TouchTickService): Promise<void> {
    const running = service.runTick();
    await jest.runAllTimersAsync();
    await running;
  }

  it('sends the owner ONE message listing every chat that lacks an article or a video', async () => {
    const { service, telegram, ownerBot } = build([
      { ...NOTHING, noArticle: true },
      { ...NOTHING, noVideo: [{ chatId: '2', clientName: 'client-2', article: 'X9999' }] },
      { ...NOTHING, noArticle: true },
    ]);
    await runTick(service);

    expect(ownerBot.sendWithButtons).toHaveBeenCalledTimes(1);
    expect(telegram.sendOwnerMessage).not.toHaveBeenCalled();
    const { text, rows } = ownerBot.sendWithButtons.mock.calls[0][0] as { text: string; rows: { data: string }[][] };
    expect(rows.map((row) => row[0].data)).toEqual(['retry:1', 'textonly:1', 'retry:3', 'textonly:3', 'retry:2', 'textonly:2']);
    expect(text).toContain('client-1');
    expect(text).toContain('client-3');
    expect(text).toContain('X9999');
  });

  it('lists the chats skipped by the dialog with the reason, and a "touch anyway" button under each', async () => {
    const skipped = (id: string, reason: string) => ({ chatId: id, clientName: `client-${id}`, reason, attemptId: `att-${id}` });
    const { service, telegram, ownerBot } = build([{ ...NOTHING, skipped: skipped('1', 'Клиентка написала «не цікаво»') }, { ...NOTHING, skipped: skipped('2', 'цена/скидка') }, { ...NOTHING, noArticle: true }]);
    await runTick(service);

    expect(telegram.sendOwnerMessage).not.toHaveBeenCalled();
    const { text, rows } = ownerBot.sendWithButtons.mock.calls[0][0] as { text: string; rows: { data: string }[][] };
    expect(text).toContain('Не касаемся');
    expect(text).toContain('не цікаво');
    expect(rows.map((row) => row[0].data)).toEqual(['retry:3', 'textonly:3', 'force:att-1', 'force:att-2']);
  });

  it('says nothing when every chat had what it needed', async () => {
    const { service, telegram } = build([NOTHING, { ...NOTHING, touched: true }]);
    await runTick(service);
    expect(telegram.sendOwnerMessage).not.toHaveBeenCalled();
  });

  it('offers only the chats whose touch really went out for closing', async () => {
    const { service, closer } = build([{ ...NOTHING, touched: true, sent: true }, { ...NOTHING, touched: true, sent: false }, NOTHING]);
    await runTick(service);
    expect(closer.closeAfterTouch).toHaveBeenCalledTimes(1);
    expect(closer.closeAfterTouch).toHaveBeenCalledWith(expect.objectContaining({ id: '1' }));
  });

  it('goes on with the other chats when one check fails', async () => {
    const { service, processChat, ownerBot } = build([NOTHING, { ...NOTHING, noArticle: true }]);
    processChat.mockReset();
    processChat.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce({ ...NOTHING, noArticle: true });
    await runTick(service);

    expect(processChat).toHaveBeenCalledTimes(2);
    expect(ownerBot.sendWithButtons).toHaveBeenCalledTimes(1);
  });

  it('does not read a settled chat again until it changes, and keeps reading the others', async () => {
    const { service, processChat } = build([{ ...NOTHING, settled: true }, NOTHING]);
    processChat.mockResolvedValue(NOTHING);
    await runTick(service);
    await runTick(service);
    expect(processChat.mock.calls.map((call) => (call[0] as { chat: ChatListItem }).chat.id)).toEqual(['1', '2', '2']);
  });
});
