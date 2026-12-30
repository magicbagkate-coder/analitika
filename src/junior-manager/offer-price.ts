import type { Product, ProductColour } from './shop-data.types';

import { SAYS_FLAWED } from './drop-false-markdown';
import { isMarkedDown, namesPrice } from './markdown-price';

const SENTENCE_BREAK = /(?<=[.!?…\p{Extended_Pictographic}])\s+/u;
const PRICE = /\d[\d\s\u00A0]*\s*грн/i;

type PriceWords = { price: number; line: string; said: RegExp };

/** The price a client pays for this very colour, and how the shop says it (owner, 2026-12-23: a markdown or a discount is always named). */
function describePrice(product: Product, colour: ProductColour): PriceWords | null {
  const regular = colour.price ?? product.price ?? undefined;
  if (isMarkedDown(colour.variant) && colour.price !== undefined) {
    const full = colour.fullPrice ? ` замість повної ціни ${colour.fullPrice} грн` : '';
    return { price: colour.price, line: `Ця сумочка з уцінкою, ${colour.price} грн${full}, є нюанси 🌸`, said: /уцін/i };
  }
  const discounted = colour.salePrice ?? (colour.fullPrice ? colour.price : undefined);
  const before = colour.fullPrice ?? regular;
  if (discounted !== undefined) {
    const full = before !== undefined && before > discounted ? ` замість ${before} грн` : '';
    return { price: discounted, line: `Вартість зі знижкою — ${discounted} грн${full}`, said: /знижк|замість|акці/i };
  }
  return regular === undefined ? null : { price: regular, line: `Вартість ${regular} грн`, said: /./ };
}

/**
 * The price in a suggestion is checked against the card of the colour being shown: the only chocolate bag left was a
 * marked-down one for 2360 UAH, and Alina offered it for the full 2950 (2026-12-28).
 */
export function correctOfferPrice(params: { text: string; product: Product; colour: ProductColour }): string {
  const known = describePrice(params.product, params.colour);
  if (!known) return params.text;
  const sentences = params.text.split(SENTENCE_BREAK);
  // New bags on sale went out as «з уцінкою, є нюанси» (owner's test, 2026-12-30).
  const isFalselyFlawed = SAYS_FLAWED.test(params.text) && !isMarkedDown(params.colour.variant);
  const saysTwice = sentences.filter((sentence) => PRICE.test(sentence)).length > 1;
  if (namesPrice(params.text, known.price) && known.said.test(params.text) && !isFalselyFlawed && !saysTwice) return params.text;
  const description = sentences.filter((sentence) => !PRICE.test(sentence) && !(isFalselyFlawed && SAYS_FLAWED.test(sentence))).join(' ').trim();
  const kept = description || params.text.replace(/[\s—–,-]*(вартість\s*)?[—–-]?\s*\d[\d\s\u00A0]*\s*грн.*$/is, '').trim();
  const separator = /[.!?…\p{Extended_Pictographic}]$/u.test(kept) || kept.length === 0 ? ' ' : '. ';
  return `${kept}${separator}${known.line}`.trim();
}
