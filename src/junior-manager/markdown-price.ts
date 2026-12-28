import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product, ProductColour } from './shop-data.types';

const MARKDOWN = /УЦІНКА|УЦЕНКА/i;
const SAID_MARKDOWN = /уцін/i;

/** 1С sells a marked-down piece (a bag with a flaw) as its own variant: «G07.355 BROWN_УЦІНКА». */
export const isMarkedDown = (variant: string): boolean => MARKDOWN.test(variant);

const withFullPrice = (colour: ProductColour): string => (colour.fullPrice ? ` замість повної ціни ${colour.fullPrice} грн` : '');

/** The card's note next to a marked-down or discounted colour. */
export function describeMarkdown(colour: ProductColour): string {
  if (!isMarkedDown(colour.variant) && colour.fullPrice && colour.price) return ` — ЗІ ЗНИЖКОЮ: ${colour.price} грн${withFullPrice(colour).replace('повної ціни ', '')}`;
  if (!isMarkedDown(colour.variant)) return '';
  const price = colour.price ? `${colour.price} грн${withFullPrice(colour)}` : 'ціна зі знижкою';
  return ` — З УЦІНКОЮ: ${price}; називаєш її — обов'язково скажи, що сумка з уцінкою, повну ціну і що є нюанси`;
}

export const namesPrice = (text: string, price: number): boolean => new RegExp(`(?<!\\d)${price}(?!\\d)`).test(text.replace(/(\d)[\s\u00A0](?=\d{3}(?!\d))/g, '$1'));

/**
 * A marked-down price must never reach a client as the bag's normal price (owner, 2026-12-23: «чтобы клиент понимал, что это не
 * полная цена сумки»). When the reply names such a price and does not say why, the explanation is added by code.
 */
export function explainMarkdown(params: { reply: JuniorReply; product: Product | null }): JuniorReply {
  const { reply, product } = params;
  if (!product || SAID_MARKDOWN.test(reply.text)) return reply;
  const regularPrices = product.colours.filter((colour) => !isMarkedDown(colour.variant)).map((colour) => colour.price);
  const named = product.colours.find((colour) => isMarkedDown(colour.variant) && colour.price !== undefined && !regularPrices.includes(colour.price) && namesPrice(reply.text, colour.price));
  if (!named) return reply;
  return { ...reply, text: `${reply.text}\n\nЗверніть увагу: ця сумка з уцінкою, тому ${named.price} грн${withFullPrice(named)}. Є нюанси, можу надіслати деталі 🌸` };
}
