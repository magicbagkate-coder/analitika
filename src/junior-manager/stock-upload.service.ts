import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Workbook } from 'exceljs';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

import type { OwnerDocument } from '../telegram/telegram-owner-bot.service';

import { AppConfigService } from '../config/app-config.service';
import { formatKyivDateKey } from '../kyiv-time';
import { TelegramOwnerBotService } from '../telegram/telegram-owner-bot.service';
import { parseStockRows } from './parse-stock-rows';
import { ShopKnowledgeService } from './shop-knowledge.service';

const STOCK_NOTE = 'available = 1С stock as the owner sent it to the bot; open orders are NOT subtracted (until the 1С API is connected)';

/**
 * The owner sends her 1С stock export (.xlsx) to the bot and the agent works from it at once (owner, 2026-12-10):
 * saved as stock/available_<Kyiv date>.json next to the original file, then the shop data is re-read.
 */
@Injectable()
export class StockUploadService implements OnModuleInit {
  private readonly logger = new Logger(StockUploadService.name);

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly ownerBot: TelegramOwnerBotService,
    private readonly knowledge: ShopKnowledgeService,
  ) {}

  onModuleInit(): void {
    this.ownerBot.onDocument((document) => this.acceptStockFile(document));
  }

  private async acceptStockFile(document: OwnerDocument): Promise<string | null> {
    if (!/\.xlsx$/i.test(document.fileName)) return null;
    try {
      const buffer = await this.ownerBot.downloadFile(document.fileId);
      const items = parseStockRows(await this.readRows(buffer));
      if (items.length === 0) return `⚠️ В файле «${document.fileName}» не нашла остатков: проверьте, что это отчёт 1С с колонками «Номенклатура», «Характеристика», «Итого».`;

      const dateKey = formatKyivDateKey(new Date());
      const stockDir = join(this.appConfig.getBotDataDir(), 'stock');
      mkdirSync(stockDir, { recursive: true });
      writeFileSync(join(stockDir, `ostatki_${dateKey}.xlsx`), buffer);
      writeFileSync(join(stockDir, `available_${dateKey}.json`), JSON.stringify({ note: STOCK_NOTE, items }));
      this.knowledge.reload();

      const pieces = items.reduce((sum, item) => sum + item.available, 0);
      const models = this.knowledge.getData().products.filter((product) => product.colours.length > 0);
      const withPhotos = models.filter((product) => product.photoIds.length > 0).length;
      return `✅ Остатки загружены (${dateKey}): ${items.length} позиций, ${pieces} шт. Моделей в наличии: ${models.length}, из них с фото: ${withPhotos}. Аліна уже работает по новым остаткам.`;
    } catch (error) {
      this.logger.error(`Stock upload failed: ${(error as Error).message}`);
      return `⚠️ Не получилось прочитать «${document.fileName}»: ${(error as Error).message}`;
    }
  }

  private async readRows(buffer: Buffer): Promise<string[][]> {
    const workbook = new Workbook();
    // exceljs is typed against an older Buffer; a plain ArrayBuffer copy fits both.
    const bytes = new Uint8Array(buffer).buffer;
    await workbook.xlsx.load(bytes);
    const sheet = workbook.worksheets[0];
    if (!sheet) return [];
    const rows: string[][] = [];
    sheet.eachRow((row) => rows.push([1, 2, 3].map((column) => row.getCell(column).text ?? '')));
    return rows;
  }
}
