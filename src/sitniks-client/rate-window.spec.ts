import { RateWindow } from './rate-window';

describe('RateWindow', () => {
  it('lets the limit through at once and makes the next one wait for the oldest to leave the window', async () => {
    let clock = 0;
    const waits: number[] = [];
    const window = new RateWindow({ limit: 2, windowMs: 10_000, now: () => clock, sleep: async (ms) => { waits.push(ms); clock += ms; } });
    await window.acquire();
    clock = 3_000;
    await window.acquire();
    await window.acquire();
    expect(waits).toEqual([7_000]);
    expect(clock).toBe(10_000);
  });
});
