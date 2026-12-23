import type { PromoDiscount } from './parse-promo-price';

import { applyPromoDiscount, parsePromoDiscount, parsePromoPrice } from './parse-promo-price';

const PRICE_COLUMN = 2;
const ARTICLE_COLUMN = 3;

/** `regularPrice` is the full 1С price: a row that only says "-1000 грн" is worked out from it. */
type SheetVariant = { variant: string; model: string; regularPrice?: number };

const spaced = (text: string): string => ` ${text.toUpperCase().replace(/УЦЕНКА/g, 'УЦІНКА').replace(/[^0-9A-ZА-ЯІЇЄҐ]+/g, ' ').trim()} `;
const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A variant as a pattern that ignores how the owner typed the dots and dashes: "M1234-F D..GREY" also finds "M1234-F D.GREY". */
const looseVariant = (variant: string): RegExp => new RegExp(spaced(variant).trim().split(' ').map(escapeRegExp).join('[^0-9A-Za-zА-Яа-яІіЇїЄєҐґ]+'), 'gi');

/** The text of a cell without the article itself: "01014.1100 KAHVE -1000 грн" must not read 01014.1100 as a price. */
const withoutArticles = (text: string, hits: SheetVariant[]): string => hits.reduce((left, hit) => left.replace(looseVariant(hit.variant), ' '), text);

/** What a row says about money: a price, or only a discount to take off the full 1С price. */
type RowPrice = { price: number | null; discount: PromoDiscount | null };

/** The price or the discount a row states, from its price cell first and from the article cell second; null when it says neither. */
function readRow(params: { cells: string[]; hits: SheetVariant[] }): RowPrice | null {
  const texts = [PRICE_COLUMN, ARTICLE_COLUMN].map((column) => withoutArticles(params.cells[column] ?? '', params.hits));
  const price = texts.map(parsePromoPrice).find((found) => found !== null) ?? null;
  const discount = texts.map(parsePromoDiscount).find((found) => found !== null) ?? null;
  return price === null && discount === null ? null : { price, discount };
}

/** "01014.219" and "01014.286", "F6001" and "F6001-1" are one group in the sheet: its price cell is merged over all of them. */
const familyOf = (model: string): string => model.toUpperCase().split('.')[0].replace(/-\d$/, '');

/** The model a row is about even when that colour is sold out: the longest known model its article cell names. */
function findRowModel(article: string, models: string[]): string {
  return models.filter((model) => article.includes(spaced(model))).sort((left, right) => right.length - left.length)[0] ?? '';
}

function priceFor(hit: SheetVariant, row: RowPrice): number | null {
  if (row.price !== null) return row.price;
  return row.discount && hit.regularPrice ? applyPromoDiscount({ fullPrice: hit.regularPrice, discount: row.discount }) : null;
}

/**
 * Reads the owner's «продажи по скидкам» sheet (2026-12-11: «берем по цене с таблицы», it beats the 1С price) and gives the
 * price of every variant in `variants` that the sheet mentions. A row names a variant in its article cell; its price is in the
 * price cell or, in some rows, next to the article. A row that only says "-1000 грн" takes that off the full 1С price. A row
 * with nothing readable takes the price or the discount of the row above it when both belong to the same model family: the
 * sheet writes it once, in a cell merged over the group, whose first colour may be sold out and so missing from `variants`.
 */
export function matchDiscountSheet(params: { rows: string[][]; variants: SheetVariant[] }): { [variant: string]: number } {
  const prices: { [variant: string]: number } = {};
  // A variant without a digit ("BLACK") is no article: it would match any colour word in the sheet.
  const known = params.variants.filter((item) => /\d/.test(item.variant)).map((item) => ({ ...item, key: spaced(item.variant) }));
  const models = [...new Set(known.map((item) => item.model))].filter((model) => /\d/.test(model));
  let lastFamily = '';
  let lastRow: RowPrice | null = null;
  for (const cells of params.rows) {
    const article = spaced(cells[ARTICLE_COLUMN] ?? '');
    const hits = known.filter((item) => article.includes(item.key));
    const family = familyOf(hits[0]?.model ?? findRowModel(article, models));
    const carried: RowPrice | null = family !== '' && family === lastFamily ? lastRow : null;
    const stated: RowPrice[] = [readRow({ cells, hits }), carried].filter((row): row is RowPrice => row !== null);
    lastFamily = family;
    lastRow = stated[0] ?? null;
    hits.forEach((hit) => {
      const price = stated.map((row) => priceFor(hit, row)).find((found) => found !== null) ?? null;
      if (price !== null) prices[hit.variant] = price;
    });
  }
  return prices;
}
