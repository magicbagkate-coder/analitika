import type { BasProduct } from '../mcp/mcp.types';
import type { OneCDocument } from '../onec-sales/onec-sales.types';

import { lastReceiptDate, type PurchaseCosts } from '../onec-sales/purchase-costs';
import { isBag } from './is-bag';

export type ProductRow = { article: string; arrived: string | null; sold_2w: number; sold_4w: number; stock: number; reels: number };

type ProductsInput = { sales: OneCDocument[]; stock: BasProduct[]; costs: PurchaseCosts; reels: Map<string, number>; now: Date };

const DAY_MS = 86_400_000;
const LYING_DAYS = 28;
const TOP_SIZE = 10;
const LIST_SIZE = 15;
const LYING_MIN_STOCK = 5;

const kyivDate = (date: Date): string => date.toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' });

/** Same spelling rule everywhere an article is matched: upper case, single spaces. */
export const productKey = (article: string): string => article.toUpperCase().replace(/\s+/g, ' ').trim();

/** 28 days ending yesterday (Kyiv): the sales the products block needs, at most one 1С request. */
export function productsPeriod(now: Date): { from: string; to: string } {
  return { from: kyivDate(new Date(now.getTime() - LYING_DAYS * DAY_MS)), to: kyivDate(new Date(now.getTime() - DAY_MS)) };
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
 * last 2 and 4 weeks, stock over every warehouse, arrival = the latest receipt invoice; bags and backpacks
 * only («D-», certificates, belts and the like are not). Reels still come from «анализ по товару».
 */
export function summarizeProducts(input: ProductsInput): object {
  const { from, to } = productsPeriod(input.now);
  const from2w = kyivDate(new Date(input.now.getTime() - 14 * DAY_MS));
  const sold2w = soldByArticle(input.sales, from2w);
  const sold4w = soldByArticle(input.sales, from);
  // Sales lines carry no name: the 1С catalog tells a bag from a belt, so an article missing from it stays out.
  const bags = new Map(input.stock.filter((row) => isBag(row.name)).map((row) => [productKey(row.article), row]));
  const rows: ProductRow[] = [...bags].map(([key, row]) => ({
    article: row.article,
    arrived: lastReceiptDate({ costs: input.costs, article: row.article, barcodes: row.barcodes }),
    sold_2w: sold2w.get(key) ?? 0,
    sold_4w: sold4w.get(key) ?? 0,
    stock: row.stock_by_warehouse.reduce((sum, item) => sum + item.qty, 0),
    reels: input.reels.get(key) ?? 0,
  }));
  const top = rows.filter((row) => row.sold_2w > 0).sort((a, b) => b.sold_2w - a.sold_2w).slice(0, TOP_SIZE);
  const ending = rows.filter((row) => row.sold_2w >= 2 && row.stock <= Math.max(2, Math.round(row.sold_2w / 2))).sort((a, b) => b.sold_2w - a.sold_2w).slice(0, LIST_SIZE);
  // Only goods that were already here 4 weeks ago: a fresh arrival has not had the time to sell (owner, 2026-12-16).
  const lying = rows.filter((row) => row.sold_4w === 0 && row.stock >= LYING_MIN_STOCK && (row.arrived === null || row.arrived <= from)).sort((a, b) => b.stock - a.stock).slice(0, LIST_SIZE);
  return { window_2w: [from2w, to], window_4w: [from, to], top, ending, lying };
}
