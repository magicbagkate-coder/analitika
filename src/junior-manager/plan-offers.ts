import type { JuniorOffer } from '../claude/junior-offers';
import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product, ProductColour } from './shop-data.types';

import { dropPlaceholders } from './drop-placeholders';
import { explainMarkdown } from './markdown-price';
import { colourWord, photosOfColour, sameColour } from './photo-menu';

/** An offer ready to go out: its text and the photo number that follows it (null when the model has no photo of that colour). */
export type PlannedOffer = { text: string; product: Product; photoNumber: number | null };

type PlanParams = { offers: JuniorOffer[]; findProduct: (key: string) => Product | null; isSent: (photo: string) => boolean };

const EMPTY_REPLY: JuniorReply = { text: '', modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };

export const photoMark = (product: Product, number: number): string => `${product.key}#${number}`;

function findColour(product: Product, wanted: string): ProductColour | undefined {
  const inStock = product.colours.filter((colour) => colour.available > 0);
  if (wanted.length === 0) return inStock.find((colour) => photosOfColour(product, colourWord(colour.variant)).length > 0) ?? inStock[0];
  return inStock.find((colour) => sameColour(colour.variant, wanted));
}

function planOffer(params: { offer: JuniorOffer; findProduct: PlanParams['findProduct']; isSent: PlanParams['isSent'] }): PlannedOffer | null {
  const product = params.findProduct(params.offer.article);
  const colour = product ? findColour(product, params.offer.colour) : undefined;
  if (!product || !colour) return null;
  const clean = dropPlaceholders({ ...EMPTY_REPLY, text: params.offer.text });
  if (clean.handoff !== 'none') return null;
  const photos = photosOfColour(product, colourWord(colour.variant));
  const photoNumber = photos.find((number) => !params.isSent(photoMark(product, number))) ?? null;
  return { text: explainMarkdown({ reply: clean, product }).text, product, photoNumber };
}

/**
 * The bags to suggest, checked by code: the model and colour are in stock, and the photo is picked from the tags, not by the
 * language model. A bag with no photo to show is dropped while another one has it (owner, 2026-12-28: «если она что-то
 * предлагает, пусть сразу отправляет фотографии»).
 */
export function planOffers(params: PlanParams): PlannedOffer[] {
  const planned = params.offers.map((offer) => planOffer({ ...params, offer })).filter((offer): offer is PlannedOffer => offer !== null);
  const unique = planned.filter((offer, index) => planned.findIndex((other) => other.product.key === offer.product.key && other.photoNumber === offer.photoNumber) === index);
  const withPhoto = unique.filter((offer) => offer.photoNumber !== null);
  return withPhoto.length > 0 ? withPhoto : unique;
}
