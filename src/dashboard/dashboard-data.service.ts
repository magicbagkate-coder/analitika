import { Injectable, Logger } from '@nestjs/common';

import type { OneCDocument } from '../onec-sales/onec-sales.types';

import { BasReadClient } from '../mcp/bas-read-client.service';
import { ManagerMetricsService } from '../mcp/manager-metrics.service';
import { SheetReaderService } from '../mcp/sheets/sheet-reader.service';
import { OneCDocumentsClient } from '../onec-sales/onec-documents.client';
import { OneCPurchaseCostsService } from '../onec-sales/onec-purchase-costs.service';
import { DYNAMICS_TAB } from '../manager-dynamics/dynamics-sheet.writer';
import { DashboardPanelsService } from './dashboard-panels.service';
import { splitManagerScreens } from './manager-screens';
import { marginPeriods, summarizeMargin } from './margin-summary';
import { summarizeAds } from './marketing-summary';
import { isInside, monthWindows, yesterdayOf, type Window } from './periods';
import { ProductPhotosService } from './product-photos.service';
import { summarizeReturns } from './returns-summary';
import { summarizeSales } from './sales-summary';
import { summarizeSmm } from './smm-summary';
import { summarizeSocials } from './socials-summary';
import { parseAds, parseSmmOrders, reelDates } from './parse-marketing';
import { parseProducts } from './parse-products';
import { productKey, productsPeriod, summarizeProducts } from './products-summary';
import { parseReturns } from './parse-returns';
import { parseSocials } from './parse-socials';
import { parseStatistics } from './parse-statistics';

/**
 * Everything the director's page shows, gathered on request from the same sources ChatGPT reads (2026-12-15): the
 * «Статистика» sheet, «анализ по товару», the touch sheet, live 1С stock, this server's manager metrics and the managers'
 * money screenshots. A block that fails is reported as such; the others still show.
 */
@Injectable()
export class DashboardDataService {
  private readonly logger = new Logger(DashboardDataService.name);

  constructor(
    private readonly sheets: SheetReaderService,
    private readonly managers: ManagerMetricsService,
    private readonly bas: BasReadClient,
    private readonly panels: DashboardPanelsService,
    private readonly onecDocuments: OneCDocumentsClient,
    private readonly purchaseCosts: OneCPurchaseCostsService,
    private readonly photos: ProductPhotosService,
  ) {}

  async build(): Promise<object> {
    const now = new Date();
    const [sales, products, touches, managers, dynamics] = await Promise.all([
      this.safe('sales', () => this.sales(now)),
      this.safe('products', () => this.products(now)),
      this.safe('touches', () => this.touches()),
      this.safe('managers', () => this.managerTable(now)),
      this.safe('dynamics', () => this.dynamics(now)),
    ]);
    const [ads, smm, socials, returns, margin] = await Promise.all([this.safe('ads', () => this.ads(now)), this.safe('smm', () => this.smm(now)), this.safe('socials', () => this.socials()), this.safe('returns', () => this.returns(now)), this.safe('margin', () => this.margin(now))]);
    return { updated_at: now.toISOString(), sales, margin, products, touches, managers, dynamics, ads, smm, socials, returns, panels: this.panels.list(), layout: this.panels.layout() };
  }

  /** The goods tables of the director's page alone, for the page «Товар» (owner, 2026-12-23). */
  async buildGoods(): Promise<object> {
    const now = new Date();
    return { updated_at: now.toISOString(), products: await this.safe('products', () => this.products(now)), panels: [], layout: { tabs: [{ name: 'Товар', items: ['products'] }] } };
  }

  /** The sales department's page (owner, 2026-12-23): no 1С money block, so purchase cost and margin never leave the server for it. */
  async buildSales(): Promise<object> {
    const now = new Date();
    const [sales, dynamics, managers, touches, returns] = await Promise.all([
      this.safe('sales', () => this.sales(now)),
      this.safe('dynamics', () => this.dynamics(now)),
      this.safe('managers', () => this.managerTable(now)),
      this.safe('touches', () => this.touches()),
      this.safe('returns', () => this.returns(now)),
    ]);
    return { updated_at: now.toISOString(), sales, dynamics, managers, touches, returns, panels: [], layout: { tabs: [{ name: 'Отдел продаж', items: ['sales', 'money', 'shifts', 'managers', 'touches', 'returns'] }] } };
  }

  /** The marketing page (owner, 2026-12-23): leads, SMM, socials, returns and goods; no ads, no 1С money, nothing per manager. */
  async buildMarketing(): Promise<object> {
    const now = new Date();
    const [sales, smm, socials, returns, products] = await Promise.all([
      this.safe('sales', () => this.sales(now)),
      this.safe('smm', () => this.smm(now)),
      this.safe('socials', () => this.socials()),
      this.safe('returns', async () => ({ ...(await this.returns(now)), managers: [] })),
      this.safe('products', () => this.products(now)),
    ]);
    const layout = { tabs: [{ name: 'Маркетинг', items: ['sales', 'smm', 'socials', 'returns', 'products'] }] };
    return { updated_at: now.toISOString(), sales, smm, socials, returns, products, panels: [], hide: ['orders_by_day', 'sources_month', 'returns_by_manager'], layout };
  }

  private async sales(now: Date): Promise<object> {
    return summarizeSales({ days: parseStatistics({ rows: (await this.sheets.readTab({ key: 'statistics', tab: 'октябрь' })).values, today: now }), now });
  }

  /** Top / ending / lying from 1С sales of every warehouse and stock of the four sale warehouses; reels from «анализ по товару». */
  private async products(now: Date): Promise<object> {
    const [sales, stock, costs, reels] = await Promise.all([this.onecDocuments.documents({ ...productsPeriod(now), kind: 'sales' }), this.bas.listAll(), this.purchaseCosts.costs(), this.reelsByArticle()]);
    return summarizeProducts({ sales, stock: stock.rows, costs, reels, photoOf: (item) => this.photos.find(item), now });
  }

  /** Reels per article from Валя's sheet: the tables still show without them if the sheet cannot be read. */
  private async reelsByArticle(): Promise<Map<string, number>> {
    try {
      const { products } = parseProducts((await this.sheets.readTab({ key: 'products', tab: 'отчет' })).values);
      return new Map(products.map((product) => [productKey(product.article), product.reels]));
    } catch (error) {
      this.logger.warn(`No reels for the products block: ${String(error)}`);
      return new Map();
    }
  }

  private async touches(): Promise<object> {
    const rows = (await this.sheets.readTab({ key: 'touches', tab: 'По неделям' })).values;
    return { weeks: rows.slice(2, 8).map((row) => ({ week: row[0], sent: Number(row[1]) || 0, replied: Number(row[4]) || 0, ordered: Number(row[5]) || 0, status: row[20] ?? '' })).reverse() };
  }

  private async managerTable(now: Date): Promise<object> {
    const { month, day } = monthWindows(yesterdayOf(now));
    const read = (window: Window): Promise<object[]> => this.managers.summary({ from: window[0], to: window[1] });
    const [monthRows, dayRows] = await Promise.all([read(month), read(day)]);
    return { windows: { month, day }, month: monthRows, day: dayRows };
  }

  /** Screenshots the owner sends the bot: the latest money table per manager, and the daily shift reports. */
  private async dynamics(now: Date): Promise<object> {
    const rows = (await this.sheets.readTab({ key: 'touches', tab: DYNAMICS_TAB }).catch(() => ({ values: [] as string[][] }))).values.slice(1);
    return splitManagerScreens({ rows, today: now });
  }

  private async ads(now: Date): Promise<object> {
    return summarizeAds({ days: parseAds((await this.sheets.readTab({ key: 'products', tab: 'Реклама' })).values), now });
  }

  private async smm(now: Date): Promise<object> {
    const orders = parseSmmOrders((await this.sheets.readTab({ key: 'smm_orders', tab: 'заказы' })).values);
    const reels = reelDates({ rows: (await this.sheets.readTab({ key: 'products', tab: 'отчет' })).values, today: now });
    return summarizeSmm({ orders, reels, now });
  }

  private async socials(): Promise<object> {
    return summarizeSocials(parseSocials((await this.sheets.readTab({ key: 'socials', tab: 'Соцсети' })).values));
  }

  /** Orders of each period come from «Статистика», so the share of refusals and returns is against real orders. */
  private async returns(now: Date): Promise<object> {
    const cases = parseReturns((await this.sheets.readTab({ key: 'returns', tab: 'Сервісне звернення' })).values);
    const days = parseStatistics({ rows: (await this.sheets.readTab({ key: 'statistics', tab: 'октябрь' })).values, today: now });
    const ordersIn = (window: Window): number | null => {
      const inside = days.filter((day) => isInside(day.date, window));
      return inside.length ? inside.reduce((sum, day) => sum + day.sold, 0) : null;
    };
    return summarizeReturns({ cases, now, ordersIn, photoOf: (item) => this.photos.find(item) });
  }

  /** Sales, returns and margin from 1С: cost from the last receipt invoice before each sale. */
  private async margin(now: Date): Promise<object> {
    const periods = marginPeriods(now);
    const read = async (kind: 'sales' | 'returns'): Promise<OneCDocument[]> => (await Promise.all(periods.map((period) => this.onecDocuments.documents({ ...period, kind })))).flat();
    const [sales, returns, costs] = await Promise.all([read('sales'), read('returns'), this.purchaseCosts.costs()]);
    return summarizeMargin({ sales, returns, costs, now });
  }

  private async safe(block: string, read: () => Promise<object>): Promise<object> {
    try {
      return await read();
    } catch (error) {
      this.logger.warn(`Dashboard block ${block} failed: ${(error as Error).message}`);
      return { error: 'нет данных сейчас' };
    }
  }
}
