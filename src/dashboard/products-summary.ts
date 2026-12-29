import type { BasProduct } from '../mcp/mcp.types';
import type { OneCDocument } from '../onec-sales/onec-sales.types';

import { SALE_WAREHOUSES } from '../junior-manager/onec-stock.constants';
import { lastReceiptDate, type PurchaseCosts } from '../onec-sales/purchase-costs';
import { isBag } from './is-bag';
import { monthWindows, shiftDate, yesterdayOf } from './periods';
import type { ProductPhoto } from './pick-product-photo';

export type ProductRow = { article: string; model: string; arrived: string | null; sold_month: number; sold_day: number; sold_2w: number; sold_4w: number; stock: number; reels: number };

type ProductsInput = { sales: OneCDocument[]; stock: BasProduct[]; costs: PurchaseCosts; reels: Map<string, number>; photoOf: (item: { article: string; model: string }) => ProductPhoto | null; now: Date };

const LYING_DAYS = 28;
const TOP_SIZE = 10;
const LIST_SIZE = 15;
const LYING_MIN_STOCK = 5;

/** Same spelling rule everywhere an article is matched: upper case, single spaces. */
export const productKey = (article: string): string => article.toUpperCase().replace(/\s+/g, ' ').trim();

/** The month so far or 28 days, whichever is longer, ending yesterday (Kyiv): at most 31 days, one 1С request. */
export function productsPeriod(now: Date): { from: string; to: string } {
  const to = yesterdayOf(now);
  const [monthStart] = monthWindows(to).month;
  const lyingFrom = shiftDate(to, 1 - LYING_DAYS);
  return { from: monthStart < lyingFrom ? monthStart : lyingFrom, to };
}

function soldByArticle(sales: OneCDocument[], from: string): Map<string, number> {
  const sold = new Map<string, number>();
  sales.filter((doc) => doc.date >= from).forEach((doc) => doc.lines.forEach((line) => {
    sold.set(productKey(line.article), (sold.get(productKey(line.article)) ?? 0) + line.qty);
  }));
  return sold;
}

/**
 * Top sellers, items running out and items lying unsold, all from 1С (owner, 2026-12-21): sales of every warehouse for the
 * month, yesterday (owner, 2026-12-22) and the last 2 and 4 weeks, stock only in the four warehouses the shop sells from (owner, 2026-12-29), arrival = the latest receipt invoice; bags and backpacks
 * only («D-», certificates, belts and the like are not). Reels still come from «анализ по товару».
 */
export function summarizeProducts(input: ProductsInput): object {
  const to = yesterdayOf(input.now);
  const from4w = shiftDate(to, 1 - LYING_DAYS);
  const from2w = shiftDate(to, -13);
  const { month, day } = monthWindows(to);
  const soldMonth = soldByArticle(input.sales, month[0]);
  const soldDay = soldByArticle(input.sales, to);
  const sold2w = soldByArticle(input.sales, from2w);
  const sold4w = soldByArticle(input.sales, from4w);
  // Sales lines carry no name: the 1С catalog tells a bag from a belt, so an article missing from it stays out.
  const bags = new Map(input.stock.filter((row) => isBag(row.name)).map((row) => [productKey(row.article), row]));
  const rows: ProductRow[] = [...bags].map(([key, row]) => ({
    article: row.article,
    model: row.model,
    arrived: lastReceiptDate({ costs: input.costs, article: row.article, barcodes: row.barcodes }),
    sold_month: soldMonth.get(key) ?? 0,
    sold_day: soldDay.get(key) ?? 0,
    sold_2w: sold2w.get(key) ?? 0,
    sold_4w: sold4w.get(key) ?? 0,
    stock: row.stock_by_warehouse.filter((item) => SALE_WAREHOUSES.includes(item.warehouse)).reduce((sum, item) => sum + item.qty, 0),
    reels: input.reels.get(key) ?? 0,
  }));
  const top = rows.filter((row) => row.sold_month > 0).sort((a, b) => b.sold_month - a.sold_month).slice(0, TOP_SIZE);
  const topDay = rows.filter((row) => row.sold_day > 0).sort((a, b) => b.sold_day - a.sold_day || b.sold_month - a.sold_month).slice(0, TOP_SIZE);
  const ending = rows.filter((row) => row.sold_2w >= 2 && row.stock <= Math.max(2, Math.round(row.sold_2w / 2))).sort((a, b) => b.sold_2w - a.sold_2w).slice(0, LIST_SIZE);
  // Only goods that were already here 4 weeks ago: a fresh arrival has not had the time to sell (owner, 2026-12-16).
  const lying = rows.filter((row) => row.sold_4w === 0 && row.stock >= LYING_MIN_STOCK && (row.arrived === null || row.arrived <= from4w)).sort((a, b) => b.stock - a.stock).slice(0, LIST_SIZE);
  const withPhoto = (list: ProductRow[]): object[] => list.map((row) => ({ ...row, ...input.photoOf(row) }));
  return { month, day, window_2w: [from2w, to], window_4w: [from4w, to], top: withPhoto(top), top_day: withPhoto(topDay), ending: withPhoto(ending), lying: withPhoto(lying) };
}
