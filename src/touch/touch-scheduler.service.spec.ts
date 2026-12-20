import { TouchSchedulerService } from './touch-scheduler.service';

type Clock = { checkClock: () => Promise<void>; runDailyJob: () => Promise<boolean> };

function build(params: { leftOver?: boolean; window?: { startHour: number; endHour: number } } = {}) {
  const config = { getTouchTargetStatuses: () => ['Вибір товару', 'Новий БОТ'], getTouchWindow: () => params.window ?? { startHour: 0, endHour: 24 } };
  const reportStatus = { isBusy: () => false };
  const tick = { runTick: jest.fn().mockResolvedValue(undefined) };
  const newBot = { hasLeftOver: jest.fn().mockReturnValue(params.leftOver === true), runPass: jest.fn().mockResolvedValue(undefined) };
  const telegram = { sendOwnerMessage: jest.fn().mockResolvedValue(undefined) };
  const service = new TouchSchedulerService(config as never, reportStatus as never, tick as never, {} as never, {} as never, {} as never, {} as never, telegram as never, newBot as never);
  const clock = service as unknown as Clock;
  jest.spyOn(clock, 'runDailyJob').mockResolvedValue(false);
  return { clock, tick, newBot };
}

describe('TouchSchedulerService priority', () => {
  it('runs the «Вибір товару» check before any new-bot touch', async () => {
    const { clock, tick, newBot } = build();
    await clock.checkClock();
    expect(tick.runTick).toHaveBeenCalledTimes(1);
    expect(newBot.runPass).not.toHaveBeenCalled();

    await clock.checkClock();
    expect(newBot.runPass).toHaveBeenCalledTimes(1);
  });

  it('stops the new-bot pass once the «Вибір товару» check is due again', async () => {
    const { clock, newBot } = build();
    await clock.checkClock();
    await clock.checkClock();
    const { shouldStop } = newBot.runPass.mock.calls[0][0] as { shouldStop: () => boolean };
    expect(shouldStop()).toBe(false);

    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60 * 1000);
    expect(shouldStop()).toBe(true);
    jest.restoreAllMocks();
  });

  it('goes on with a stopped new-bot pass without waiting 20 minutes', async () => {
    const { clock, newBot } = build({ leftOver: true });
    await clock.checkClock();
    await clock.checkClock();
    await clock.checkClock();
    expect(newBot.runPass).toHaveBeenCalledTimes(2);
  });

  it('reads no chats outside the touch window', async () => {
    const { clock, tick, newBot } = build({ window: { startHour: 0, endHour: 0 } });
    await clock.checkClock();
    expect(tick.runTick).not.toHaveBeenCalled();
    expect(newBot.runPass).not.toHaveBeenCalled();
  });
});
