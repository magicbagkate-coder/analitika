import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product, ProductColour } from './shop-data.types';

import { SENTENCE_BREAK } from './drop-placeholders';
import { isMarkedDown, namesPrice } from './markdown-price';

/** «Нюанси» are what the shop calls the flaws of a marked-down bag. */
export const SAYS_FLAWED = /(?<!без\s+(?:жодних\s+)?)(?:уцін|уцен|нюанс)/i;
const PRICE = /\d[\d\s\u00A0]*\s*грн/i;

const discountLine = (colour: ProductColour): string => `Вартість зі знижкою — ${colour.price} грн замість ${colour.fullPrice} грн`;

/**
 * New bags on sale were called «з уцінкою, є нюанси», and the client asked whether there is anything without flaws (owner's test,
 * 2026-12-30). When the price is that of an ordinary colour, the sentence is said over again as a discount.
 */
export function dropFalseMarkdown(params: { reply: JuniorReply; product: Product | null }): JuniorReply {
  const { reply, product } = params;
  if (!product || !SAYS_FLAWED.test(reply.text)) return reply;
  const priced = (text: string, marked: boolean): ProductColour | undefined => product.colours.find((colour) => isMarkedDown(colour.variant) === marked && colour.price !== undefined && namesPrice(text, colour.price));
  if (priced(reply.text, true) || !priced(reply.text, false)) return reply;
  const sentences = reply.text.split(SENTENCE_BREAK).map((sentence) => {
    const colour = priced(sentence, false);
    if (!SAYS_FLAWED.test(sentence)) return sentence;
    if (!PRICE.test(sentence) || !colour) return sentence.includes('?') ? sentence : '';
    return colour.fullPrice ? `${discountLine(colour)} 🌸` : `Вартість ${colour.price} грн 🌸`;
  });
  return { ...reply, text: sentences.filter((sentence) => sentence.length > 0).join(' ') };
}
