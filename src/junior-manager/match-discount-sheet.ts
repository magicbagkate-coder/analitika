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

/** The price or the discount a row states, from its price cell first and from the article cell second. */
function readRow(params: { cells: string[]; hits: SheetVariant[] }): { price: number | null; discountText: string } {
  const texts = [PRICE_COLUMN, ARTICLE_COLUMN].map((column) => withoutArticles(params.cells[column] ?? '', params.hits));
  const price = texts.map(parsePromoPrice).find((found) => found !== null) ?? null;
  return { price, discountText: texts.find((text) => parsePromoDiscount(text) !== null) ?? '' };
}

/**
 * Reads the owner's «продажи по скидкам» sheet (2026-12-11: «берем по цене с таблицы», it beats the 1С price) and gives the
 * price of every variant in `variants` that the sheet mentions. A row names a variant in its article cell; its price is in the
 * price cell or, in some rows, next to the article. A row that only says "-1000 грн" takes that off the full 1С price. A row
 * with nothing readable takes the price of the row above it when both belong to the same model (the sheet writes the price
 * once per model group).
 */
export function matchDiscountSheet(params: { rows: string[][]; variants: SheetVariant[] }): { [variant: string]: number } {
  const prices: { [variant: string]: number } = {};
  // A variant without a digit ("BLACK") is no article: it would match any colour word in the sheet.
  const known = params.variants.filter((item) => /\d/.test(item.variant)).map((item) => ({ ...item, key: spaced(item.variant) }));
  let lastModel = '';
  let lastPrice: number | null = null;
  for (const cells of params.rows) {
    const article = spaced(cells[ARTICLE_COLUMN] ?? '');
    const hits = known.filter((item) => article.includes(item.key));
    if (hits.length === 0) continue;
    const row = readRow({ cells, hits });
    const discount = parsePromoDiscount(row.discountText);
    const sameModel = hits.every((hit) => hit.model === lastModel);
    hits.forEach((hit) => {
      const fromDiscount = discount && hit.regularPrice ? applyPromoDiscount({ fullPrice: hit.regularPrice, discount }) : null;
      const price: number | null = row.price ?? fromDiscount ?? (sameModel ? lastPrice : null);
      if (price !== null) prices[hit.variant] = price;
    });
    const priced = prices[hits[0].variant];
    if (priced === undefined) continue;
    lastModel = hits[0].model;
    lastPrice = priced;
  }
  return prices;
}
