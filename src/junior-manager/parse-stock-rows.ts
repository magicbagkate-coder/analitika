import type { StockItem } from './shop-data.types';

/**
 * Rows of the 1С stock report as the owner exports it (2026-12-09): "Номенклатура, Ед. изм." | "Характеристика" | "Итого".
 * The header, the "Итого" line and rows without an article or a number are skipped; "2 325,000" style numbers are read.
 */
export function parseStockRows(rows: string[][]): StockItem[] {
  return rows
    .filter((row) => row.length >= 3 && row[1].trim().length > 0 && row[0].trim() !== 'Итого')
    .map((row) => ({ row, quantity: Number(row[2].replace(/\s/g, '').replace(',', '.')) }))
    .filter((item) => Number.isFinite(item.quantity) && item.quantity > 0)
    .map(({ row, quantity }) => {
      const variant = row[1].trim();
      return { name: row[0].replace(/,\s*шт\s*$/, '').trim(), variant, model: variant.split(/\s+/)[0], available: quantity };
    });
}
