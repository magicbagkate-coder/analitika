/** Runs the job for every item, at most `workers` at a time, in the items' order. */
export async function runInPool<T>(params: { items: T[]; workers: number; job: (item: T) => Promise<void> }): Promise<void> {
  let next = 0;
  const work = async (): Promise<void> => {
    while (next < params.items.length) {
      const item = params.items[next];
      next += 1;
      await params.job(item);
    }
  };
  const count = Math.max(1, Math.min(params.workers, params.items.length));
  await Promise.all(Array.from({ length: count }, () => work()));
}
