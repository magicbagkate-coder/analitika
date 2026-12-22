import { Injectable, Logger } from '@nestjs/common';

import { BasReadClient } from '../mcp/bas-read-client.service';
import { ManagerMetricsService } from '../mcp/manager-metrics.service';
import { SheetReaderService } from '../mcp/sheets/sheet-reader.service';
import { OneCDocumentsClient } from '../onec-sales/onec-documents.client';
import { OneCPurchaseCostsService } from '../onec-sales/onec-purchase-costs.service';
import { DYNAMICS_TAB } from '../manager-dynamics/dynamics-sheet.writer';
import { DashboardPanelsService } from './dashboard-panels.service';
import { splitManagerScreens } from './manager-screens';
import { marginPeriod, summarizeMargin } from './margin-summary';
import { summarizeAds, weekWindows } from './marketing-summary';
import { summarizeReturns } from './returns-summary';
import { summarizeSmmWeeks } from './smm-summary';
import { summarizeSocials } from './socials-summary';
import { parseAds, parseSmmOrders, reelDates } from './parse-marketing';
import { parseProducts } from './parse-products';
import { productKey, productsPeriod, summarizeProducts } from './products-summary';
import { parseReturns } from './parse-returns';
import { parseSocials } from './parse-socials';
import { parseStatistics, type StatisticsDay } from './parse-statistics';

const DAY_MS = 86_400_000;
const CHARTED_SOURCES = ['Instagram 1', 'Instagram 2'];
const kyivDate = (date: Date): string => date.toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' });
const pct = (part: number, total: number): number | null => (total > 0 ? Math.round((part / total) * 1000) / 10 : null);

type Totals = { leads: number; target: number; sold: number; conversion: number | null };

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

  private async sales(now: Date): Promise<object> {
    // Today's row is still being filled in (zeros until the evening): only finished days count.
    const days = parseStatistics({ rows: (await this.sheets.readTab({ key: 'statistics', tab: 'октябрь' })).values, today: now }).filter((day) => day.date < kyivDate(now));
    const last = days.slice(-14);
    const week = days.slice(-7);
    const previous = days.slice(-14, -7);
    const sources = new Map<string, { leads: number; target: number; orders: number }>();
    week.forEach((day) => day.sources.forEach((source) => {
      const sum = sources.get(source.source) ?? { leads: 0, target: 0, orders: 0 };
      sources.set(source.source, { leads: sum.leads + source.leads, target: sum.target + source.target, orders: sum.orders + source.orders });
    }));
    return {
      days: last.map((day) => ({ date: day.date, leads: day.leads, target: day.target, sold: day.sold, conversion: pct(day.sold, day.target) })),
      // Instagram 1 and 2 day by day, each charted on its own (owner, 2026-12-15).
      by_source_days: CHARTED_SOURCES.map((source) => ({ source, days: last.map((day) => ({ date: day.date, leads: day.sources.find((item) => item.source === source)?.leads ?? 0, target: day.sources.find((item) => item.source === source)?.target ?? 0 })) })),
      this_week: totals(week),
      last_week: totals(previous),
      week_from: week[0]?.date ?? null,
      week_to: week[week.length - 1]?.date ?? null,
      by_source: [...sources.entries()].map(([source, sum]) => ({ source, ...sum, conversion: pct(sum.orders, sum.target || sum.leads) })).filter((row) => row.leads > 0 || row.orders > 0),
    };
  }

  /** Top / ending / lying from 1С sales and stock of every warehouse; reels from «анализ по товару». */
  private async products(now: Date): Promise<object> {
    const [sales, stock, costs, reels] = await Promise.all([this.onecDocuments.documents({ ...productsPeriod(now), kind: 'sales' }), this.bas.listAll(), this.purchaseCosts.costs(), this.reelsByArticle()]);
    return summarizeProducts({ sales, stock: stock.rows, costs, reels, now });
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
    const to = kyivDate(new Date(now.getTime() - DAY_MS));
    const from = kyivDate(new Date(now.getTime() - 7 * DAY_MS));
    return { from, to, rows: await this.managers.summary({ from, to }) };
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
    return summarizeSmmWeeks({ orders, reels, now });
  }

  private async socials(): Promise<object> {
    return summarizeSocials(parseSocials((await this.sheets.readTab({ key: 'socials', tab: 'Соцсети' })).values));
  }

  /** Orders of each 7-day window come from «Статистика», so the share of refusals and returns is against real orders. */
  private async returns(now: Date): Promise<object> {
    const cases = parseReturns((await this.sheets.readTab({ key: 'returns', tab: 'Сервісне звернення' })).values);
    const days = parseStatistics({ rows: (await this.sheets.readTab({ key: 'statistics', tab: 'октябрь' })).values, today: now });
    const { current, previous } = weekWindows(now);
    const orders = (window: [string, string]): number | null => { const inside = days.filter((day) => day.date >= window[0] && day.date <= window[1]); return inside.length ? inside.reduce((sum, day) => sum + day.sold, 0) : null; };
    return summarizeReturns({ cases, now, orders: { current: orders(current), previous: orders(previous) } });
  }

  /** Sales, returns and margin from 1С: cost from the last receipt invoice before each sale. */
  private async margin(now: Date): Promise<object> {
    const period = marginPeriod(now);
    const [sales, returns, costs] = await Promise.all([this.onecDocuments.documents({ ...period, kind: 'sales' }), this.onecDocuments.documents({ ...period, kind: 'returns' }), this.purchaseCosts.costs()]);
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

function totals(days: StatisticsDay[]): Totals {
  const sum = days.reduce((acc, day) => ({ leads: acc.leads + day.leads, target: acc.target + day.target, sold: acc.sold + day.sold }), { leads: 0, target: 0, sold: 0 });
  return { ...sum, conversion: pct(sum.sold, sum.target) };
}
