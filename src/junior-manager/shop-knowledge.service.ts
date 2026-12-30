import { Injectable, Logger } from '@nestjs/common';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import type { BuildProductsParams } from './build-products';
import type { OneCSnapshot } from './onec-stock.types';
import type { Playbook, Product, RealExchange, ShopData, StockItem } from './shop-data.types';

import { AppConfigService } from '../config/app-config.service';
import { buildProducts } from './build-products';
import { readGoldenAnswers } from './golden-answers';
import { matchArrivalPhotos } from './match-arrival-photos';
import { isWebPhoto, mergePhotoIndexes, webPhotoUrl, type PhotoIndexFile } from './merge-photo-indexes';
import { DiscountSheetService } from './discount-sheet.service';
import { matchDiscountSheet } from './match-discount-sheet';
import { OneCStockService } from './onec-stock.service';
import { sayOneTexture } from './one-texture';
import { sayRealLeather } from './real-leather';
import { ReservedStockService } from './reserved-stock.service';

const RELOAD_AFTER_MS = 5 * 60 * 1000;
const STOCK_FILE = /^available_(\d{4}-\d{2}-\d{2})\.json$/;
const SALE_FILE = /^sale_minus50_(\d{4}-\d{2}-\d{2})\.json$/;

type SaleFile ={ items?: { variant: string; salePrice: number }[] };
type StockFile = { items?: StockItem[] };
type LessonLine = { groups?: string[]; result?: { moments?: { situation?: string; client?: string; manager?: string; worked?: boolean }[] } };
const MAX_EXCHANGE_LENGTH = 500;
/** A bare "[фото]" or "Добре 😊" teaches nothing: only answers with some words in them are kept as examples. */
const isTeaching = (text: string): boolean => text.replace(/\[(фото|відео)\]/g, '').replace(/[^a-zа-яіїєґ]/gi, '').length >= 15;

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
    private readonly oneCStock: OneCStockService,
    private readonly discountSheet: DiscountSheetService,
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
    if (isWebPhoto(fileId)) return webPhotoUrl(fileId);
    return `https://lh3.googleusercontent.com/d/${fileId}?name=photo.jpg`;
  }

  /** A 300-px copy for the agent to look at: a fraction of the tokens of the full photo. */
  previewUrl(fileId: string): string {
    if (isWebPhoto(fileId)) return webPhotoUrl(fileId);
    return `https://lh3.googleusercontent.com/d/${fileId}=w300`;
  }

  /** An 800-px copy for the photo expert: enough to see compartments and pockets. */
  expertPhotoUrl(fileId: string): string {
    if (isWebPhoto(fileId)) return webPhotoUrl(fileId);
    return `https://lh3.googleusercontent.com/d/${fileId}=w800`;
  }

  private load(): ShopData {
    const root = this.appConfig.getBotDataDir();
    const stockDir = join(root, 'stock');
    const onec = this.oneCStock.getSnapshot();
    const stockFile = onec ? '1С (live)' : this.newestFile(stockDir, STOCK_FILE);
    const params: BuildProductsParams = {
      stock: onec ? onec.items : this.readStockFile(stockDir, stockFile),
      photoTags: this.readJson(join(stockDir, 'photo_tags.json')) ?? undefined,
      strapScores: this.readJson(join(stockDir, 'photo_straps.json')) ?? undefined,
      onecPrices: onec ? { ...onec.prices, ...this.readSheetPrices(onec) } : undefined,
      regularPrices: onec?.regularPrices,
      reserved: this.reservedStock.getLines(),
      photos: mergePhotoIndexes({
        work: this.readJson<PhotoIndexFile>(join(stockDir, 'work_photo_index.json')) ?? {},
        studio: this.readJson<PhotoIndexFile>(join(stockDir, 'bot_photo_index.json')) ?? {},
        site: this.readJson<PhotoIndexFile>(join(stockDir, 'site_photo_index.json')) ?? {},
        tags: this.readJson(join(stockDir, 'photo_tags.json')) ?? undefined,
      }),
      catalogPrices: this.readJson(join(stockDir, 'catalog.json')) ?? {},
      invoicePrices: this.readInvoicePrices(join(stockDir, 'price_list.json')),
      sizes: this.readJson(join(root, 'bag-sizes', 'bag_sizes.json')) ?? [],
      sale: this.readSale(stockDir),
    };
    const products = this.attachRecognitionPhotos(this.attachLooks(buildProducts(params), stockDir), root);
    const playbooks = this.readPlaybooks(join(root, 'dialogs', 'library'));
    const exchanges = this.readExchanges(join(root, 'dialogs', 'lessons.jsonl'));
    const golden = this.readGolden(join(root, 'dialogs', 'golden.json'));
    this.logger.log(`Shop data loaded: ${products.length} models from ${stockFile ?? 'no stock file'}, ${playbooks.length} playbooks, ${exchanges.length} real exchanges, ${golden.length} golden answers`);
    return { products, playbooks, exchanges, golden, loadedAt: Date.now(), stockFile: stockFile ?? '' };
  }

  /** The latest arrival invoice price of each model (price_list.json built from the arrivals group). */
  private readInvoicePrices(path: string): { [model: string]: number } {
    const rows = this.readJson<{ model: string; price: number; priceDate: string }[]>(path) ?? [];
    const latest = new Map<string, { price: number; priceDate: string }>();
    rows.forEach((row) => {
      const known = latest.get(row.model);
      if (!known || row.priceDate > known.priceDate) latest.set(row.model, row);
    });
    return Object.fromEntries([...latest.entries()].map(([model, row]) => [model, row.price]));
  }

  /** The owner's discount sheet beats 1С: its prices, and its "-1000 грн" rows worked out from the full 1С price. */
  private readSheetPrices(onec: OneCSnapshot): { [variant: string]: number } {
    const variants = onec.items.map((item) => ({ variant: item.variant, model: item.model, regularPrice: onec.regularPrices[item.variant] }));
    return matchDiscountSheet({ rows: this.discountSheet.getRows(), variants });
  }

  /** The «Вигляд» text of each model (model_descriptions.json): what makes search by looks work. */
  private attachLooks(products: Product[], stockDir: string): Product[] {
    const looks = this.readJson<{ [model: string]: string }>(join(stockDir, 'model_descriptions.json')) ?? {};
    const features = this.readJson<{ [model: string]: string }>(join(stockDir, 'model_features.json')) ?? {};
    products.forEach((product) => {
      product.look = looks[product.key] && sayOneTexture(sayRealLeather({ text: looks[product.key], names: product.names }));
      product.features = features[product.key];
    });
    return products;
  }

  /** Every model in stock keeps the arrival photos that carry its article, so a screenshot of it can still be recognised. */
  private attachRecognitionPhotos(products: Product[], root: string): Product[] {
    const dir = join(root, 'arrival-photos');
    if (!existsSync(dir)) return products;
    const inStock = products.filter((product) => product.colours.length > 0);
    const matched = matchArrivalPhotos({ files: readdirSync(dir), modelKeys: inStock.map((product) => product.key) });
    inStock.forEach((product) => {
      product.recognitionFiles = matched[product.key];
    });
    return products;
  }

  /** The bytes of an arrival photo for the recognition tool; null when the file is gone. */
  readArrivalPhoto(file: string): Buffer | null {
    const path = join(this.appConfig.getBotDataDir(), 'arrival-photos', file);
    return existsSync(path) ? readFileSync(path) : null;
  }

  private readStockFile(stockDir: string, file: string | null): StockItem[] {
    return file ? (this.readJson<StockFile>(join(stockDir, file))?.items ?? []) : [];
  }

  private readSale(stockDir: string): { variant: string; salePrice: number }[] {
    const file = this.newestFile(stockDir, SALE_FILE);
    return file ? (this.readJson<SaleFile>(join(stockDir, file))?.items ?? []) : [];
  }

  /** The verified moments of the 2000 dialogs that worked: what a client wrote and how our manager answered. */
  private readExchanges(path: string): RealExchange[] {
    if (!existsSync(path)) return [];
    return readFileSync(path, 'utf8')
      .split('\n')
      .filter((line) => line.length > 0)
      .flatMap((line) => {
        const lesson = JSON.parse(line) as LessonLine;
        const fromOrder = (lesson.groups ?? []).includes('order');
        return (lesson.result?.moments ?? [])
          .filter((moment) => moment.worked === true && typeof moment.client === 'string' && typeof moment.manager === 'string' && !moment.client.startsWith('(') && moment.manager.length <= MAX_EXCHANGE_LENGTH && isTeaching(moment.manager))
          .map((moment) => ({ situation: moment.situation ?? '', client: moment.client as string, manager: moment.manager as string, fromOrder }));
      });
  }

  /** A broken file must not stop her: she then learns from the real replies, as before. */
  private readGolden(path: string): RealExchange[] {
    try {
      return readGoldenAnswers(path);
    } catch (error) {
      this.logger.warn(`Could not read the golden answers: ${(error as Error).message}`);
      return [];
    }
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
