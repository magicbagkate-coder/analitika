import { runInPool } from './run-in-pool';

describe('runInPool', () => {
  it('runs every item once and never more than the workers at a time', async () => {
    let running = 0;
    let peak = 0;
    const seen: number[] = [];
    await runInPool({
      items: [1, 2, 3, 4, 5, 6, 7],
      workers: 3,
      job: async (item) => {
        running += 1;
        peak = Math.max(peak, running);
        await new Promise((resolve) => setTimeout(resolve, 5));
        seen.push(item);
        running -= 1;
      },
    });
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(peak).toBe(3);
  });

  it('does nothing for no items', async () => {
    const job = jest.fn();
    await runInPool({ items: [], workers: 3, job });
    expect(job).not.toHaveBeenCalled();
  });
});
