import { getKyivHourMinute } from '../kyiv-time';

type Product = { stem: RegExp; noun: string; plural: string; pronoun: 'він' | 'вона' };

/** What the bot's price message may name (checked on 200 chats, 2026-12-03); the earliest one in the text is the product. */
const PRODUCTS: Product[] = [
  { stem: /рюкзак/i, noun: 'рюкзак', plural: 'рюкзаки', pronoun: 'він' },
  { stem: /гаман/i, noun: 'гаманець', plural: 'гаманці', pronoun: 'він' },
  { stem: /клатч/i, noun: 'клатч', plural: 'клатчі', pronoun: 'він' },
  { stem: /бананк/i, noun: 'бананку', plural: 'бананки', pronoun: 'вона' },
  { stem: /[сc]умоч|[сc]умк|[сc]умок/i, noun: 'сумку', plural: 'сумки', pronoun: 'вона' },
  { stem: /модел/i, noun: 'модель', plural: 'моделі', pronoun: 'вона' },
];

/** Several models in one price message: "Модель 1 - … грн; Модель 2 - …", "Сумки з …", "Моделі з …". */
const SEVERAL_MODELS = /модель\s*2|вартість моделей|(^|[\s!.])([сc]умки|[сc]умочки|моделі|клатчі|рюкзаки|гаманці)\s+(з|із)\s/i;
const EVENING_FROM_HOUR = 18;

function findMaterial(text: string): string {
  if (/водовідштовхувальн\S*\s+текстил/i.test(text)) return ' з водовідштовхувального текстилю';
  if (/водонепроникн\S*\s+текстил/i.test(text)) return ' з водонепроникного текстилю';
  const leather = /шкір/i.test(text);
  const suede = /замш/i.test(text);
  if (leather && suede) return ' з натуральної шкіри та замші';
  if (leather) return ' з натуральної шкіри';
  return suede ? ' з натуральної замші' : '';
}

function findProduct(text: string): Product | null {
  const found = PRODUCTS.map((product) => ({ product, at: text.search(product.stem) })).filter((item) => item.at >= 0);
  if (found.length === 0) return null;
  return found.reduce((first, item) => (item.at < first.at ? item : first)).product;
}

/**
 * The touch for a client of the new-bot status (owner's wording, 2026-12-02): which item and material she asked the
 * price of is taken from the bot's own price message — a backpack is a backpack, not "сумка" (owner, 2026-12-03).
 * Null when the message does not say what it was: such a client is left alone.
 */
export function writeNewBotTouchText(params: { priceText: string; now: Date }): string | null {
  const product = findProduct(params.priceText);
  if (product === null) return null;

  const greeting = getKyivHourMinute(params.now).hour >= EVENING_FROM_HOUR ? 'Добрий вечір' : 'Добрий день';
  const material = findMaterial(params.priceText);
  if (SEVERAL_MODELS.test(params.priceText)) {
    return `${greeting} 🤍 Ви цікавились ціною на ${product.plural}${material}. Підкажіть, будь ласка, якась із моделей Вам підійшла, чи підібрати схожу в іншому бюджеті або розмірі?`;
  }
  // "…ціною на модель… схожу модель…" says it twice: then just "схожу".
  const similar = product.noun === 'модель' ? 'схожу' : 'схожу модель';
  return `${greeting} 🤍 Ви цікавились ціною на ${product.noun}${material}. Підкажіть, будь ласка, ${product.pronoun} Вам підходить, чи підібрати ${similar} в іншому бюджеті або розмірі?`;
}
