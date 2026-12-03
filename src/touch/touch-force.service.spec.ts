import { TouchForceService } from './touch-force.service';

const DETAILS = { id: 'c1', status: 'Вибір товару', tags: [], assignedManagerId: null, clientId: null, userName: 'Іра', initialSource: 'instagram' };

function build(params: { attempt: object | null; result?: object; latestTouch?: object }) {
  const log = { findById: jest.fn().mockResolvedValue(params.attempt), clearMissingAlerted: jest.fn().mockResolvedValue(undefined), findLatestMadeTouch: jest.fn().mockResolvedValue(params.latestTouch ?? null) };
  const chats = { getChat: jest.fn().mockResolvedValue(DETAILS) };
  const chat = { processChat: jest.fn().mockResolvedValue({ hasUnansweredTouch: false, touched: true, noArticle: false, noVideo: [], skipped: null, ...params.result }) };
  const telegram = { sendOwnerMessage: jest.fn().mockResolvedValue(undefined) };
  const ownerBot = { sendWithButtons: jest.fn().mockResolvedValue(1) };
  const library = { forgetList: jest.fn() };
  const service = new TouchForceService(log as never, chats as never, chat as never, telegram as never, ownerBot as never, library as never);
  return { service, chat, telegram, log, ownerBot, library };
}

const SKIPPED = { chatId: 'c1', clientName: 'Іра', state: 'skipped' };
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('TouchForceService', () => {
  it('answers the button at once and prepares the touch against the bot\'s own decision', async () => {
    const { service, chat, telegram } = build({ attempt: SKIPPED });
    expect(await service.forceTouch('a1')).toBe('Готовлю касание…');
    await settle();

    expect(chat.processChat).toHaveBeenCalledWith(expect.objectContaining({ pass: 'morning', force: true, chat: expect.objectContaining({ id: 'c1', initialSource: 'instagram' }) }));
    expect(telegram.sendOwnerMessage).not.toHaveBeenCalled();
  });

  it('does nothing for a touch that is no longer skipped', async () => {
    const { service, chat } = build({ attempt: { ...SKIPPED, state: 'sent' } });
    expect(await service.forceTouch('a1')).toBe('Уже обработано');
    expect(chat.processChat).not.toHaveBeenCalled();
  });

  it('reads the video folder anew when the owner says she added a video', async () => {
    const { service, library, chat } = build({ attempt: null });
    expect(await service.retryTouch('c1')).toBe('Проверяю чат…');
    await settle();
    expect(library.forgetList).toHaveBeenCalledTimes(1);
    expect(chat.processChat).toHaveBeenCalledWith(expect.objectContaining({ force: false, chat: expect.objectContaining({ id: 'c1' }) }));
  });

  it('says the touch was already sent instead of "the chat changed"', async () => {
    const touchedAt = new Date(Date.now() - 5 * 60_000);
    const { service, telegram, ownerBot } = build({ attempt: null, result: { touched: false }, latestTouch: { touchedAt } });
    await service.retryTouch('c1');
    await settle();
    await settle();
    expect(telegram.sendOwnerMessage).toHaveBeenCalledWith(expect.stringContaining('касание уже отправлено в'));
    expect(ownerBot.sendWithButtons).not.toHaveBeenCalled();
  });

  it('answers "not found" for an unknown touch', async () => {
    expect(await build({ attempt: null }).service.forceTouch('zzz')).toBe('Не найдено');
  });

  it('tells the owner why when nothing could be prepared, with a retry button', async () => {
    const { service, ownerBot } = build({ attempt: SKIPPED, result: { touched: false, noArticle: true } });
    await service.forceTouch('a1');
    await settle();
    expect(ownerBot.sendWithButtons).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringContaining('нет заметки с артикулом') }));
  });
});

describe('TouchForceService.textOnlyTouch', () => {
  it('prepares a touch without video by the usual rules, not against the dialog', async () => {
    const { service, chat } = build({ attempt: null });
    expect(await service.textOnlyTouch('c1')).toBe('Готовлю касание без видео…');
    await settle();

    expect(chat.processChat).toHaveBeenCalledWith(expect.objectContaining({ pass: 'morning', force: false, textOnly: true, chat: expect.objectContaining({ id: 'c1' }) }));
  });
});

describe('TouchForceService.retryTouch', () => {
  it('forgets the old "missing" alert and prepares the touch by the usual rules, not against the dialog', async () => {
    const { service, chat, log, telegram } = build({ attempt: null });
    expect(await service.retryTouch('c1')).toBe('Проверяю чат…');
    await settle();

    expect(log.clearMissingAlerted).toHaveBeenCalledWith('c1');
    expect(chat.processChat).toHaveBeenCalledWith(expect.objectContaining({ pass: 'morning', force: false, chat: expect.objectContaining({ id: 'c1' }) }));
    expect(telegram.sendOwnerMessage).not.toHaveBeenCalled();
  });

  it('names the article that still has no video', async () => {
    const noVideo = [{ chatId: 'c1', clientName: 'Іра', article: 'M1111' }];
    const { service, ownerBot } = build({ attempt: null, result: { touched: false, noVideo } });
    await service.retryTouch('c1');
    await settle();
    const sent = ownerBot.sendWithButtons.mock.calls[0][0] as { text: string; rows: { data: string }[][] };
    expect(sent.text).toContain('M1111');
    expect(sent.rows.map((row) => row[0].data)).toEqual(['retry:c1', 'textonly:c1']);
  });
});
