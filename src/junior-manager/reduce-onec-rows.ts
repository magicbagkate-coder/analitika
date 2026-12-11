import type { OneCRow, OneCSnapshot } from './onec-stock.types';

import { SALE_WAREHOUSES } from './onec-stock.constants';

type ReducedRows = Pick<OneCSnapshot, 'items' | 'prices' | 'regularPrices'>;

/** 1С writes the markdown mark in Russian ("УЦЕНКА"); every other file of ours (stock xlsx, -50% list, orders) uses "УЦІНКА". */
const normalizeVariant = (article: string): string => article.replace(/УЦЕНКА/g, 'УЦІНКА').replace(/\s+/g, ' ').trim();

/**
 * Keeps only what the shop can sell: pieces lying in the four sale warehouses (the other warehouses are not ours to sell
 * from). `stock_free` is NOT used: it adds up all warehouses and does not subtract reservations (checked 2026-12-11).
 * The price of a variant is its promo (Instagram) price when 1С has one, otherwise the regular price.
 */
export function reduceOneCRows(rows: OneCRow[]): ReducedRows {
  const items = new Map<string, ReducedRows['items'][number]>();
  const prices: ReducedRows['prices'] = {};
  const regularPrices: ReducedRows['regularPrices'] = {};
  rows.forEach((row) => {
    if (!row.article) return;
    const available = (row.stock_by_warehouse ?? []).filter((line) => SALE_WAREHOUSES.includes(line.warehouse)).reduce((sum, line) => sum + line.qty, 0);
    if (available <= 0) return;
    const variant = normalizeVariant(row.article);
    const known = items.get(variant);
    items.set(variant, { name: row.name, variant, model: row.model, available: (known?.available ?? 0) + available });
    const price = row.promo_price && row.promo_price > 0 ? row.promo_price : row.price;
    if (price && price > 0) prices[variant] = price;
    if (row.price && row.price > 0) regularPrices[variant] = row.price;
  });
  return { items: [...items.values()], prices, regularPrices };
}
