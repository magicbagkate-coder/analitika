import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';

import type { ReceiptLine } from './onec-sales.types';

import { OneCDocumentsClient } from './onec-documents.client';
import { RECEIPTS_FROM, RECEIPTS_REFRESH_MS } from './onec-sales.constants';
import { buildPurchaseCosts, type PurchaseCosts } from './purchase-costs';

type Loaded = { costs: PurchaseCosts; loadedAt: number };

const isoDay = (date: Date): string => date.toISOString().slice(0, 10);

/** Calendar months from January 2024 to the current one, as 1С periods (a request may not exceed 31 days). */
function monthsUntil(now: Date): Array<{ from: string; to: string }> {
  const count = (now.getUTCFullYear() - RECEIPTS_FROM.year) * 12 + now.getUTCMonth() + 2 - RECEIPTS_FROM.month;
  return Array.from({ length: count }, (_, index) => ({
    from: isoDay(new Date(Date.UTC(RECEIPTS_FROM.year, RECEIPTS_FROM.month - 1 + index, 1))),
    to: isoDay(new Date(Date.UTC(RECEIPTS_FROM.year, RECEIPTS_FROM.month + index, 0))),
  }));
}

/**
 * Purchase prices from every 1С receipt invoice since 2024 (~40 one-month requests, ~40 s), read at start-up and again every
 * 6 hours; a stale copy keeps answering while the new one is read.
 */
@Injectable()
export class OneCPurchaseCostsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(OneCPurchaseCostsService.name);
  private loaded: Loaded | null = null;
  private loading: Promise<Loaded> | null = null;

  constructor(private readonly client: OneCDocumentsClient) {}

  onApplicationBootstrap(): void {
    this.refresh().catch((error: Error) => this.logger.warn(`Receipt invoices not read at start-up: ${error.message}`));
  }

  async costs(): Promise<PurchaseCosts> {
    if (!this.loaded) return (await this.refresh()).costs;
    if (Date.now() - this.loaded.loadedAt > RECEIPTS_REFRESH_MS) this.refresh().catch((error: Error) => this.logger.warn(`Receipt invoices not re-read: ${error.message}`));
    return this.loaded.costs;
  }

  private refresh(): Promise<Loaded> {
    this.loading ??= this.load().finally(() => (this.loading = null));
    return this.loading;
  }

  private async load(): Promise<Loaded> {
    const lines: ReceiptLine[] = [];
    for (const month of monthsUntil(new Date())) lines.push(...(await this.client.receipts(month)));
    this.loaded = { costs: buildPurchaseCosts(lines), loadedAt: Date.now() };
    this.logger.log(`Receipt invoices read: ${lines.length} lines`);
    return this.loaded;
  }
}
