import type { JuniorOffer } from '../claude/junior-offers';
import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';

import { dropPlaceholders } from './drop-placeholders';
import { findOfferColour } from './offer-colour';
import { correctOfferPrice } from './offer-price';
import { colourWord, photosOfColour } from './photo-menu';

/** An offer ready to go out: its text and the photo number that follows it (null when the model has no photo of that colour). */
export type PlannedOffer = { text: string; product: Product; photoNumber: number | null };

type PlanParams = { offers: JuniorOffer[]; findProduct: (key: string) => Product | null; isSent: (photo: string) => boolean };

const EMPTY_REPLY: JuniorReply = { text: '', modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };

const MAX_SHOWN = 3;

export const photoMark = (product: Product, number: number): string => `${product.key}#${number}`;

function planOffer(params: { offer: JuniorOffer; findProduct: PlanParams['findProduct']; isSent: PlanParams['isSent'] }): PlannedOffer | null {
  const product = params.findProduct(params.offer.article);
  const colour = product ? findOfferColour({ product, wanted: params.offer.colour, text: params.offer.text }) : undefined;
  if (!product || !colour) return null;
  const clean = dropPlaceholders({ ...EMPTY_REPLY, text: params.offer.text });
  if (clean.handoff !== 'none') return null;
  const photos = photosOfColour(product, colourWord(colour.variant));
  const photoNumber = photos.find((number) => !params.isSent(photoMark(product, number))) ?? null;
  return { text: correctOfferPrice({ text: clean.text, product, colour }), product, photoNumber };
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
  return (withPhoto.length > 0 ? withPhoto : unique).slice(0, MAX_SHOWN);
}
