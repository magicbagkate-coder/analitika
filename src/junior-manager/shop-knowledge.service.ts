import { Injectable, Logger } from '@nestjs/common';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import type { BuildProductsParams } from './build-products';
import type { Playbook, Product, ShopData, StockItem } from './shop-data.types';

import { AppConfigService } from '../config/app-config.service';
import { buildProducts } from './build-products';
import { ReservedStockService } from './reserved-stock.service';

const RELOAD_AFTER_MS = 5 * 60 * 1000;
const STOCK_FILE = /^available_(\d{4}-\d{2}-\d{2})\.json$/;
const SALE_FILE = /^sale_minus50_(\d{4}-\d{2}-\d{2})\.json$/;

type SaleFile = { items?: { variant: string; salePrice: number }[] };
type StockFile = { items?: StockItem[] };

/**
 * Everything the agent knows about the goods, read from the files the owner's stock exports are turned into
 * (/home/cloud/bot-data, mounted read-only). Re-read every few minutes, so a new stock file is picked up without a restart.
 */
@Injectable()
export class ShopKnowledgeService {
  private readonly logger = new Logger(ShopKnowledgeService.name);
  private data: ShopData | null = null;

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly reservedStock: ReservedStockService,
  ) {}

  getData(): ShopData {
    if (this.data && Date.now() - this.data.loadedAt < RELOAD_AFTER_MS) return this.data;
    this.data = this.load();
    return this.data;
  }

  /** A new stock file was just saved: read everything again now, not in five minutes. */
  reload(): void {
    this.data = this.load();
  }

  findProduct(key: string): Product | null {
    const wanted = key.trim().toUpperCase();
    return this.getData().products.find((product) => product.key.toUpperCase() === wanted) ?? null;
  }

  /** Public Drive photos sent as images: https + inline + a .jpg name (2026-12-08, the only form Instagram shows as a photo). */
  photoUrl(fileId: string): string {
    return `https://lh3.googleusercontent.com/d/${fileId}?name=photo.jpg`;
  }

  /** A 400-px copy for the agent to look at: a fraction of the tokens of the full photo. */
  previewUrl(fileId: string): string {
    return `https://lh3.googleusercontent.com/d/${fileId}=w400`;
  }

  /** An 800-px copy for the photo expert: enough to see compartments and pockets. */
  expertPhotoUrl(fileId: string): string {
    return `https://lh3.googleusercontent.com/d/${fileId}=w800`;
  }

  private load(): ShopData {
    const root = this.appConfig.getBotDataDir();
    const stockDir = join(root, 'stock');
    const stockFile = this.newestFile(stockDir, STOCK_FILE);
    const params: BuildProductsParams = {
      stock: stockFile ? (this.readJson<StockFile>(join(stockDir, stockFile))?.items ?? []) : [],
      reserved: this.reservedStock.getLines(),
      photos: this.readJson(join(stockDir, 'bot_photo_index.json')) ?? {},
      sizes: this.readJson(join(root, 'bag-sizes', 'bag_sizes.json')) ?? [],
      sale: this.readSale(stockDir),
    };
    const products = buildProducts(params);
    const playbooks = this.readPlaybooks(join(root, 'dialogs', 'library'));
    this.logger.log(`Shop data loaded: ${products.length} models from ${stockFile ?? 'no stock file'}, ${playbooks.length} playbooks`);
    return { products, playbooks, loadedAt: Date.now(), stockFile: stockFile ?? '' };
  }

  private readSale(stockDir: string): { variant: string; salePrice: number }[] {
    const file = this.newestFile(stockDir, SALE_FILE);
    return file ? (this.readJson<SaleFile>(join(stockDir, file))?.items ?? []) : [];
  }

  private readPlaybooks(dir: string): Playbook[] {
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
      .filter((file) => file.endsWith('.json') && !file.startsWith('_'))
      .map((file) => this.readJson<Playbook>(join(dir, file)))
      .filter((playbook): playbook is Playbook => playbook !== null && Array.isArray(playbook.rules) && Array.isArray(playbook.examples));
  }

  /** Files are named by date (available_2026-12-09.json): the newest date wins. */
  private newestFile(dir: string, pattern: RegExp): string | null {
    if (!existsSync(dir)) return null;
    const files = readdirSync(dir).filter((file) => pattern.test(file)).sort();
    return files.length > 0 ? files[files.length - 1] : null;
  }

  private readJson<T>(path: string): T | null {
    if (!existsSync(path)) return null;
    try {
      return JSON.parse(readFileSync(path, 'utf8')) as T;
    } catch (error) {
      this.logger.warn(`Could not read ${path}: ${(error as Error).message}`);
      return null;
    }
  }
}
