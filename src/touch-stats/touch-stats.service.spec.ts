import { TouchStatsService } from './touch-stats.service';

function sentTouch(id: string) {
  return { id, chatId: `chat-${id}`, sourceStatus: 'Вибір товару', touchedAt: new Date(Date.now() - 60 * 60_000), repliedAt: null, orderedAt: null, outcomeCheckedAt: null };
}

function build() {
  const log = { findSentTouches: jest.fn().mockResolvedValue([sentTouch('1'), sentTouch('2'), sentTouch('3')]), saveOutcome: jest.fn().mockResolvedValue(undefined) };
  const messages = { listMessages: jest.fn().mockResolvedValue({ data: [] }) };
  const writer = { isConfigured: () => true, writeTable: jest.fn().mockResolvedValue(undefined) };
  const service = new TouchStatsService(log as never, messages as never, writer as never, { listVideos: jest.fn().mockResolvedValue([]) } as never);
  return { service, messages, writer };
}

describe('TouchStatsService.refresh', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'], advanceTimers: true }));
  afterEach(() => jest.useRealTimers());

  it('stops checking chats once the report has started and still writes the sheet', async () => {
    const { service, messages, writer } = build();
    let checked = 0;
    messages.listMessages.mockImplementation(async () => {
      checked += 1;
      return { data: [] };
    });
    await service.refresh({ shouldStop: () => checked >= 1 });

    expect(messages.listMessages).toHaveBeenCalledTimes(1);
    expect(writer.writeTable).toHaveBeenCalledTimes(3);
  });

  it('checks every chat when nothing stops it', async () => {
    const { service, messages } = build();
    await service.refresh();
    expect(messages.listMessages).toHaveBeenCalledTimes(3);
  });
});
