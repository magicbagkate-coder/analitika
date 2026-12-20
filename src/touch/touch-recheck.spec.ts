import { whenToLookAgain, type TouchRecheckInput } from './touch-recheck';

const NOW = new Date('2026-12-19T12:00:00Z');
const input = (over: Partial<TouchRecheckInput>): TouchRecheckInput => ({ decision: 'ignore', unanswered: false, anchorIsRead: true, anchorAt: null, touched: false, readSeenAt: null, waitMinutes: 60, insideTouchWindow: true, now: NOW, ...over });

describe('whenToLookAgain', () => {
  it('reads a fresh unread message again every time', () => {
    expect(whenToLookAgain(input({ anchorIsRead: false }))).toEqual({ settled: false, recheckAt: null });
    expect(whenToLookAgain(input({ anchorIsRead: false, anchorAt: new Date(NOW.getTime() - 59 * 60 * 1000) }))).toEqual({ settled: false, recheckAt: null });
  });

  it('reads a message unread for an hour again in 30 minutes', () => {
    const anchorAt = new Date(NOW.getTime() - 61 * 60 * 1000);
    expect(whenToLookAgain(input({ anchorIsRead: false, anchorAt }))).toEqual({ settled: true, recheckAt: NOW.getTime() + 30 * 60 * 1000 });
  });

  it('waits for a change of the chat after a read «no» or an unanswered touch', () => {
    expect(whenToLookAgain(input({}))).toEqual({ settled: true, recheckAt: null });
    expect(whenToLookAgain(input({ anchorIsRead: false, unanswered: true }))).toEqual({ settled: true, recheckAt: null });
  });

  it('looks again when the hour of waiting ends', () => {
    const readSeenAt = new Date(NOW.getTime() - 20 * 60_000);
    expect(whenToLookAgain(input({ decision: 'wait', readSeenAt }))).toEqual({ settled: true, recheckAt: readSeenAt.getTime() + 60 * 60_000 });
    expect(whenToLookAgain(input({ decision: 'start-waiting' }))).toEqual({ settled: true, recheckAt: NOW.getTime() + 60 * 60_000 });
  });

  it('keeps reading a waiting chat while the touch window is closed', () => {
    expect(whenToLookAgain(input({ decision: 'wait', readSeenAt: NOW, insideTouchWindow: false }))).toEqual({ settled: false, recheckAt: null });
  });

  it('waits for a change after a touch that was decided on but did not go out', () => {
    expect(whenToLookAgain(input({ decision: 'touch', touched: false }))).toEqual({ settled: true, recheckAt: null });
    expect(whenToLookAgain(input({ decision: 'touch', touched: true }))).toEqual({ settled: false, recheckAt: null });
  });
});
