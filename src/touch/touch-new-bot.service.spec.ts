import { TouchNewBotService } from './touch-new-bot.service';

const NOW = Date.now();
const at = (minutesAgo: number): string => new Date(NOW - minutesAgo * 60_000).toISOString();
const CHAT = { id: 'c1', status: 'Новий БОТ', tags: [], lastMessageCreatedAt: at(100), userName: 'Іра', userNickName: 'ira', userId: 'client-1' };
const MESSAGES = [
  { id: 'price', sentBy: 'shop', text: 'Вітаю💛 Рюкзак з натуральної шкіри. Вартість 3100 грн.', createdAt: at(119), isViewedByUser: true },
  { id: 'tap', sentBy: 'client-1', text: 'дізнатись ціну', createdAt: at(120), isViewedByUser: true },
];

function build(params: { approval?: boolean; clientTouched?: boolean } = {}) {
  const config = { getTouchMode: () => 'live', getTouchApprovalRequired: () => params.approval === true };
  const chatList = { listChats: jest.fn().mockResolvedValue({ data: [CHAT], count: 1 }) };
  const messages = { listMessages: jest.fn().mockResolvedValue({ data: MESSAGES }) };
  const row = { id: 'a1', chatId: 'c1', clientName: 'ira', sourceStatus: 'Новий БОТ', state: 'watching', messageText: '' };
  const log = {
    findLatestMadeTouch: jest.fn().mockResolvedValue(null),
    hasClientTouchSince: jest.fn().mockResolvedValue(params.clientTouched === true),
    findForAnchor: jest.fn().mockResolvedValue(null),
    createWatching: jest.fn().mockResolvedValue(row),
    savePlan: jest.fn().mockResolvedValue(undefined),
    findById: jest.fn().mockResolvedValue({ ...row, state: 'sent' }),
    claimState: jest.fn().mockResolvedValue(true),
  };
  const approval = { requestApproval: jest.fn().mockResolvedValue(undefined) };
  const sender = { sendTouch: jest.fn().mockResolvedValue(undefined) };
  const telegram = { sendOwnerMessage: jest.fn().mockResolvedValue(undefined) };
  const service = new TouchNewBotService(config as never, chatList as never, messages as never, log as never, approval as never, sender as never, telegram as never);
  return { service, log, approval, sender, telegram, chatList, messages };
}

describe('TouchNewBotService.runPass', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'Date'], advanceTimers: true }));
  afterEach(() => jest.useRealTimers());

  it('sends the text about the backpack without a Telegram list', async () => {
    const { service, log, sender, telegram } = build();
    await service.runPass({ shouldStop: () => false });

    expect(log.savePlan).toHaveBeenCalledWith({ id: 'a1', plan: expect.objectContaining({ article: '', videos: [], messageText: expect.stringContaining('ціною на рюкзак з натуральної шкіри') }) });
    expect(sender.sendTouch).toHaveBeenCalledTimes(1);
    expect(telegram.sendOwnerMessage).not.toHaveBeenCalled();
  });

  it('leaves a client who got a touch in another chat today', async () => {
    const { service, log, sender } = build({ clientTouched: true });
    await service.runPass({ shouldStop: () => false });
    expect(log.createWatching).not.toHaveBeenCalled();
    expect(sender.sendTouch).not.toHaveBeenCalled();
  });

  it('asks the owner instead of sending while touches need her approval', async () => {
    const { service, approval, sender } = build({ approval: true });
    await service.runPass({ shouldStop: () => false });
    expect(approval.requestApproval).toHaveBeenCalledTimes(1);
    expect(sender.sendTouch).not.toHaveBeenCalled();
  });

  it('stops before any chat once the report has started', async () => {
    const { service, log } = build();
    await service.runPass({ shouldStop: () => true });
    expect(log.createWatching).not.toHaveBeenCalled();
  });

  it('goes on from the chat it stopped at, without listing the status again', async () => {
    const { service, chatList, sender } = build();
    await service.runPass({ shouldStop: () => true });
    expect(service.hasLeftOver()).toBe(true);

    await service.runPass({ shouldStop: () => false });
    expect(chatList.listChats).toHaveBeenCalledTimes(1);
    expect(sender.sendTouch).toHaveBeenCalledTimes(1);
    expect(service.hasLeftOver()).toBe(false);
  });

  it('does not read an unchanged chat again, and reads it once it changes', async () => {
    const { service, chatList, messages } = build({ clientTouched: true });
    await service.runPass({ shouldStop: () => false });
    await service.runPass({ shouldStop: () => false });
    expect(messages.listMessages).toHaveBeenCalledTimes(1);

    chatList.listChats.mockResolvedValue({ data: [{ ...CHAT, lastMessageCreatedAt: at(5) }], count: 1 });
    await service.runPass({ shouldStop: () => false });
    expect(messages.listMessages).toHaveBeenCalledTimes(2);
  });

  it('looks at a chat with a fresh price again later', async () => {
    const fresh = [{ ...MESSAGES[0], createdAt: at(10) }, { ...MESSAGES[1], createdAt: at(11) }];
    const { service, messages } = build();
    messages.listMessages.mockResolvedValue({ data: fresh });
    await service.runPass({ shouldStop: () => false });
    jest.spyOn(Date, 'now').mockReturnValue(NOW + 16 * 60_000);
    await service.runPass({ shouldStop: () => false });
    expect(messages.listMessages).toHaveBeenCalledTimes(2);
  });
});
