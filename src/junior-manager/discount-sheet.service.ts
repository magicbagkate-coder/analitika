import { Injectable, Logger } from '@nestjs/common';
import { Workbook } from 'exceljs';
import { Readable } from 'stream';

import { AppConfigService } from '../config/app-config.service';

const REFRESH_AFTER_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 30 * 1000;
const COLUMNS_READ = 8;

/**
 * The owner's «продажи по скидкам» sheet as plain cells (owner, 2026-12-11: its prices beat the 1С ones). The sheet is shared by
 * link, so its CSV export needs no keys. Without the link in .env, or while Google does not answer, the last good copy is kept.
 */
@Injectable()
export class DiscountSheetService {
  private readonly logger = new Logger(DiscountSheetService.name);
  private rows: string[][] = [];
  private lastAttemptAt = 0;

  constructor(private readonly appConfig: AppConfigService) {}

  getRows(): string[][] {
    return this.rows;
  }

  /** True when a new copy was read, so the caller can rebuild the products. */
  async refreshIfStale(): Promise<boolean> {
    const url = this.appConfig.getDiscountSheetCsvUrl();
    if (!url || Date.now() - this.lastAttemptAt < REFRESH_AFTER_MS) return false;
    this.lastAttemptAt = Date.now();
    try {
      this.rows = await this.fetchRows(url);
      this.logger.log(`Discount sheet: ${this.rows.length} rows`);
      return true;
    } catch (error) {
      this.logger.warn(`Could not read the discount sheet, keeping the previous copy: ${(error as Error).message}`);
      return false;
    }
  }

  private async fetchRows(url: string): Promise<string[][]> {
    const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Google answered ${response.status}`);
    const sheet = await new Workbook().csv.read(Readable.from([Buffer.from(await response.arrayBuffer())]));
    const rows: string[][] = [];
    sheet.eachRow({ includeEmpty: true }, (row) => {
      rows.push(Array.from({ length: COLUMNS_READ }, (_, index) => String(row.getCell(index + 1).value ?? '')));
    });
    return rows;
  }
}
