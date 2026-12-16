const NUMBER = /\d+(?:[.,]\d+)?/g;
const MIN_FULL_PRICE = 500;
const MIN_DISCOUNT = 100;
/** The cheapest thing the shop sells costs more than this: a smaller result is a misread cell. */
const MIN_PROMO_PRICE = 300;

type Mention = { value: number; minus: boolean; percent: boolean };

function readMentions(text: string): Mention[] {
  return [...text.matchAll(NUMBER)].map((match) => {
    const before = text.charAt((match.index ?? 0) - 1);
    // «3800-20 %»: the owner's sheet sometimes has a space before the percent sign (2026-12-16, M1439 D.GREEN).
    const after = text.slice((match.index ?? 0) + match[0].length).trimStart().charAt(0);
    return { value: Number(match[0].replace(',', '.')), minus: before === '-' || before === '−', percent: after === '%' };
  });
}

/**
 * The price a client pays, read from the owner's free-text promo cell («продажи по скидкам»): "✅ 2500 грн", "3500-1000 грн",
 * "5600грн -2000 грн", "3800 -20%", "АКЦИЯ 2500", "2950грн ЦЕНА ДЛЯ ИНСТЫ", "4800грн /3800 грн". Null when the cell says nothing
 * we can read with certainty: then the 1С price stands.
 */
export function parsePromoPrice(raw: string): number | null {
  const price = readPromoPrice(raw);
  return price !== null && price >= MIN_PROMO_PRICE ? price : null;
}

function readPromoPrice(raw: string): number | null {
  const text = raw.replace(/\s+/g, ' ').toLowerCase();
  const afterCheck = text.split('✅')[1];
  if (afterCheck) return firstWholePrice(afterCheck);
  const slash = text.match(/(\d{3,})\s*(?:грн)?\s*\/\s*(\d{3,})/);
  if (slash) return Number(slash[2]);

  const mentions = readMentions(text);
  const full = mentions.filter((mention) => !mention.minus && !mention.percent && mention.value >= MIN_FULL_PRICE).map((mention) => mention.value);
  const discount = mentions.find((mention) => mention.minus && !mention.percent && mention.value >= MIN_DISCOUNT);
  const percent = mentions.find((mention) => mention.percent);
  if (full.length === 1 && discount) return full[0] - discount.value;
  if (full.length === 1 && percent) return Math.round(full[0] * (1 - percent.value / 100));
  if (full.length === 1 && /акци|цен[аы]/.test(text)) return full[0];
  return null;
}

/** What a cell takes off the full price when it names no full price itself ("только -1000 грн"); a part that is not there is 0. */
export type PromoDiscount = { amount: number; percent: number };

/**
 * A cell that only says how much to take off: "-1000 грн", "-20%" (owner, 2026-12-11: the full price then comes from 1С).
 * Null when the cell names a price itself or has no clear discount.
 */
export function parsePromoDiscount(raw: string): PromoDiscount | null {
  const text = raw.replace(/\s+/g, ' ').toLowerCase();
  if (parsePromoPrice(raw) !== null || text.includes('✅')) return null;
  const mentions = readMentions(text);
  if (mentions.some((mention) => !mention.minus && !mention.percent && mention.value >= MIN_FULL_PRICE)) return null;
  const amount = mentions.find((mention) => mention.minus && !mention.percent && mention.value >= MIN_DISCOUNT);
  const percent = mentions.find((mention) => mention.percent);
  if (amount && !percent) return { amount: amount.value, percent: 0 };
  if (percent && !amount) return { amount: 0, percent: percent.value };
  return null;
}

/** The full 1С price with the discount taken off; null when the result is too small to be a bag price. */
export function applyPromoDiscount(params: { fullPrice: number; discount: PromoDiscount }): number | null {
  const { fullPrice, discount } = params;
  const price = discount.amount > 0 ? fullPrice - discount.amount : Math.round(fullPrice * (1 - discount.percent / 100));
  return price >= MIN_PROMO_PRICE ? price : null;
}

function firstWholePrice(text: string): number | null {
  const match = text.match(/\d{3,}/);
  return match ? Number(match[0]) : null;
}
