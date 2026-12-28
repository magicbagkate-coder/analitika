import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { AppConfigService } from '../config/app-config.service';

import { ONEC_RETRY_AFTER_MS } from './onec-stock.constants';
import { OneCStockService } from './onec-stock.service';

const ROWS = [{ article: 'Y3112-P BLACK', model: 'Y3112-P', name: 'BALINA клатч чорний шкіра Y3112-P BLACK', price: 2800, promo_price: null, stock_by_warehouse: [{ warehouse: 'INSTAGRAM', qty: 2 }] }];

describe('OneCStockService', () => {
  const root = mkdtempSync(join(tmpdir(), 'onec-'));
  const config = { getBotDataDir: () => root, getOneCStockConfig: () => ({ url: 'http://onec.test', user: 'u', password: 'p' }) } as unknown as AppConfigService;
  const realFetch = global.fetch;
  const answer = jest.fn();

  beforeAll(() => {
    mkdirSync(join(root, 'stock'));
    global.fetch = answer as unknown as typeof fetch;
  });

  afterEach(() => jest.useRealTimers());

  afterAll(() => {
    global.fetch = realFetch;
    rmSync(root, { recursive: true, force: true });
  });

  it('tries again soon after a failure, not in ten minutes', async () => {
    jest.useFakeTimers({ now: Date.now() });
    const service = new OneCStockService(config);
    answer.mockRejectedValueOnce(new Error('fetch failed'));
    await expect(service.refreshIfStale()).resolves.toBe(false);
    await expect(service.refreshIfStale()).resolves.toBe(false);
    expect(answer).toHaveBeenCalledTimes(1);

    jest.setSystemTime(Date.now() + ONEC_RETRY_AFTER_MS);
    answer.mockResolvedValueOnce({ ok: true, json: async () => ROWS });

    await expect(service.refreshIfStale()).resolves.toBe(true);
    expect(service.getSnapshot()?.items).toHaveLength(1);
  });

  it('starts from the numbers saved before a restart', () => {
    expect(new OneCStockService(config).getSnapshot()?.items[0].model).toBe('Y3112-P');
  });
});
