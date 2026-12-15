import { SALE_WAREHOUSES } from '../junior-manager/onec-stock.constants';
import type { BasProduct } from './mcp.types';

type RawRecord = { [key: string]: unknown };

const asText = (value: unknown): string => (typeof value === 'string' ? value : '');
const asNumber = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** Copies only the known fields out of a 1С row; anything else 1С adds is dropped here. */
export function toBasProduct(raw: unknown): BasProduct | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as RawRecord;
  const article = asText(row.article);
  if (!article) return null;
  const warehouses = (Array.isArray(row.stock_by_warehouse) ? row.stock_by_warehouse : []).flatMap((item) => {
    const entry = item as RawRecord;
    return typeof entry?.warehouse === 'string' && typeof entry.qty === 'number' ? [{ warehouse: entry.warehouse, qty: entry.qty }] : [];
  });
  return {
    article,
    model: asText(row.model),
    name: asText(row.name),
    color: asText(row.color),
    barcodes: (Array.isArray(row.barcodes) ? row.barcodes : []).filter((code): code is string => typeof code === 'string'),
    price: asNumber(row.price),
    promo_price: asNumber(row.promo_price),
    stock_free: asNumber(row.stock_free) ?? 0,
    stock_by_warehouse: warehouses,
    stock_sale_warehouses: warehouses.filter((item) => SALE_WAREHOUSES.includes(item.warehouse)).reduce((sum, item) => sum + item.qty, 0),
    updated_at: asText(row.updated_at) || null,
  };
}

/** The rows of a 1С answer, which is a list or an object holding one. */
export function toBasProducts(body: unknown): BasProduct[] {
  const list = Array.isArray(body) ? body : Array.isArray((body as RawRecord)?.items) ? ((body as RawRecord).items as unknown[]) : Array.isArray((body as RawRecord)?.data) ? ((body as RawRecord).data as unknown[]) : [];
  return list.flatMap((raw) => toBasProduct(raw) ?? []);
}
