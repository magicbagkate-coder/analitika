import type { ReceiptLine } from './onec-sales.types';

/** Receipt lines by barcode and by article, each list in date order. */
export type PurchaseCosts = Map<string, ReceiptLine[]>;

const MARKDOWN_SUFFIX = /_?УЦІНКА.*$/i;

const normalize = (article: string): string => article.toUpperCase().replace(/\s+/g, ' ').trim();
const barcodeKey = (barcode: string): string => `b:${barcode}`;
const articleKey = (article: string): string => `a:${normalize(article)}`;

/** A marked-down item («… _УЦІНКА») costs what the original model cost. */
const baseArticleKey = (article: string): string => articleKey(article.replace(MARKDOWN_SUFFIX, ''));

/** Indexes the receipt invoices so the cost of a sold item can be found by its barcode or its article. */
export function buildPurchaseCosts(lines: ReceiptLine[]): PurchaseCosts {
  const costs: PurchaseCosts = new Map();
  const add = (key: string, line: ReceiptLine): void => {
    const list = costs.get(key) ?? [];
    list.push(line);
    costs.set(key, list);
  };
  [...lines].sort((a, b) => a.date.localeCompare(b.date)).forEach((line) => {
    if (line.barcode) add(barcodeKey(line.barcode), line);
    add(articleKey(line.article), line);
  });
  return costs;
}

/** Date of the latest receipt invoice of an article (or of one of its barcodes); null when none came in. */
export function lastReceiptDate(params: { costs: PurchaseCosts; article: string; barcodes: string[] }): string | null {
  const keys = [articleKey(params.article), ...params.barcodes.map(barcodeKey)];
  return keys.map((key) => params.costs.get(key)?.at(-1)?.date ?? '').sort().pop() || null;
}

/**
 * Purchase price per unit of a sold item: from the last receipt invoice on or before the sale day (the merchandiser's rule,
 * 2026-12-21), looked up by barcode, then by article, then by the article without its markdown suffix. Null when no invoice has it.
 */
export function findPurchaseCost(params: { costs: PurchaseCosts; article: string; barcode: string | null; date: string }): number | null {
  const keys = [params.barcode ? barcodeKey(params.barcode) : '', articleKey(params.article), baseArticleKey(params.article)].filter(Boolean);
  for (const key of keys) {
    const earlier = (params.costs.get(key) ?? []).filter((line) => line.date <= params.date);
    const last = earlier.at(-1);
    if (last) return last.price;
  }
  return null;
}
