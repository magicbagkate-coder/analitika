import { Injectable, Logger } from '@nestjs/common';

import type { OneCRow, OneCSnapshot } from './onec-stock.types';

import { AppConfigService } from '../config/app-config.service';
import { ONEC_MAX_AGE_MS, ONEC_REFRESH_AFTER_MS, ONEC_REQUEST_TIMEOUT_MS } from './onec-stock.constants';
import { reduceOneCRows } from './reduce-onec-rows';

/**
 * Live stock and prices from the shop's 1С (read-only HTTP service, open only to this server's IP). Without credentials in
 * .env, or when 1С stops answering for an hour, `getSnapshot` returns null and the agent uses the owner's stock file.
 */
@Injectable()
export class OneCStockService {
  private readonly logger = new Logger(OneCStockService.name);
  private snapshot: OneCSnapshot | null = null;
  private lastAttemptAt = 0;

  constructor(private readonly appConfig: AppConfigService) {}

  /** The last good 1С data, or null when there is none or it is too old to trust. */
  getSnapshot(): OneCSnapshot | null {
    if (!this.snapshot || Date.now() - this.snapshot.fetchedAt > ONEC_MAX_AGE_MS) return null;
    return this.snapshot;
  }

  /** True when new numbers were fetched, so the caller can rebuild the products. */
  async refreshIfStale(): Promise<boolean> {
    const config = this.appConfig.getOneCStockConfig();
    if (!config || Date.now() - this.lastAttemptAt < ONEC_REFRESH_AFTER_MS) return false;
    this.lastAttemptAt = Date.now();
    try {
      const rows = await this.fetchRows(config);
      const reduced = reduceOneCRows(rows);
      if (reduced.items.length === 0) throw new Error('1С sent no goods in the sale warehouses');
      this.snapshot = { ...reduced, fetchedAt: Date.now() };
      this.logger.log(`1С: ${rows.length} rows, ${reduced.items.length} variants in the sale warehouses, ${Object.keys(reduced.prices).length} prices`);
      return true;
    } catch (error) {
      this.logger.warn(`Could not read 1С, keeping the previous numbers: ${(error as Error).message}`);
      return false;
    }
  }

  private async fetchRows(config: { url: string; user: string; password: string }): Promise<OneCRow[]> {
    const login = Buffer.from(`${config.user}:${config.password}`, 'utf8').toString('base64');
    const response = await fetch(`${config.url}/stock/all`, {
      headers: { Authorization: `Basic ${login}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(ONEC_REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`1С answered ${response.status}`);
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) throw new Error('1С answered not a list');
    return rows as OneCRow[];
  }
}
