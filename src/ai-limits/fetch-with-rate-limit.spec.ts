import { fetchWithRateLimit } from './fetch-with-rate-limit';

const answer = (status: number, headers: { [name: string]: string } = {}): Response => new Response('{}', { status, headers });

describe('fetchWithRateLimit', () => {
  it('waits as long as the model asks and repeats the call', async () => {
    const send = jest.fn().mockResolvedValueOnce(answer(429, { 'retry-after': '3' })).mockResolvedValueOnce(answer(429)).mockResolvedValueOnce(answer(200));
    const sleep = jest.fn(async () => undefined);

    await expect(fetchWithRateLimit(send, sleep)).resolves.toMatchObject({ status: 200 });

    expect(sleep.mock.calls).toEqual([[3000], [4000]]);
  });

  it('gives up after three repeats and leaves other errors alone', async () => {
    const busy = jest.fn(async () => answer(429));
    const broken = jest.fn(async () => answer(503));
    const sleep = async (): Promise<void> => undefined;

    await expect(fetchWithRateLimit(busy, sleep)).resolves.toMatchObject({ status: 429 });
    await expect(fetchWithRateLimit(broken, sleep)).resolves.toMatchObject({ status: 503 });

    expect(busy).toHaveBeenCalledTimes(4);
    expect(broken).toHaveBeenCalledTimes(1);
  });
});
