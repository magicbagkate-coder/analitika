import type { OneCDocument, OneCSaleLine, ReceiptLine } from './onec-sales.types';

type RawLine = { article?: unknown; barcode?: unknown; qty?: unknown; sum?: unknown; purchase_price?: unknown };
type RawDocument = { doc_date?: unknown; warehouse?: unknown; lines?: unknown };

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const amount = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const rawDocuments = (items: unknown): RawDocument[] => (Array.isArray(items) ? items.filter((item): item is RawDocument => typeof item === 'object' && item !== null) : []);
const rawLines = (doc: RawDocument): RawLine[] => (Array.isArray(doc.lines) ? doc.lines.filter((line): line is RawLine => typeof line === 'object' && line !== null) : []);

function toLine(line: RawLine): OneCSaleLine {
  return { article: text(line.article), barcode: text(line.barcode) || null, qty: amount(line.qty), sum: amount(line.sum) };
}

/** The «items» of a /sales or /returns page; documents without a date are dropped. */
export function parseOneCDocuments(items: unknown): OneCDocument[] {
  return rawDocuments(items)
    .map((doc) => ({ date: text(doc.doc_date).slice(0, 10), warehouse: text(doc.warehouse) || 'без склада', lines: rawLines(doc).map(toLine) }))
    .filter((doc) => doc.date.length === 10);
}

/** The «items» of a /receipts page, one entry per line with a positive purchase price. */
export function parseReceiptLines(items: unknown): ReceiptLine[] {
  return rawDocuments(items).flatMap((doc) =>
    rawLines(doc)
      .map((line) => ({ date: text(doc.doc_date).slice(0, 10), article: text(line.article), barcode: text(line.barcode) || null, price: amount(line.purchase_price) }))
      .filter((line) => line.date.length === 10 && line.price > 0),
  );
}
