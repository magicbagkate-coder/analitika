import type { JuniorOffer } from '../claude/junior-offers';
import type { FitNeed, JuniorReply } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';

import { dropPlaceholders } from './drop-placeholders';
import { dropUnfoundedDetails } from './drop-unfounded-details';
import { fitsIn } from './must-fit';
import { findOfferColour } from './offer-colour';
import { correctOfferPrice } from './offer-price';
import { colourWord, photosOfColour } from './photo-menu';
import { sayRealLeather } from './real-leather';
import { putStrapFirst, showsStrap } from './shoulder-wish';

/** An offer ready to go out: its text and the photo number that follows it (null when the model has no photo of that colour). */
export type PlannedOffer = { text: string; product: Product; photoNumber: number | null };

type CheckedOffer = PlannedOffer & { wasShown: boolean };

type PlanParams = { offers: JuniorOffer[]; wornFirst?: boolean; onShoulder?: boolean; mustFit?: FitNeed; findProduct: (key: string) => Product | null; isSent: (photo: string) => boolean };

const EMPTY_REPLY: JuniorReply = { text: '', modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };

const MAX_SHOWN = 3;

export const photoMark = (product: Product, number: number): string => `${product.key}#${number}`;

/** For a party the bag is shown on the model (2026-12-29); a phone photo in jeans is no better than the bag itself. */
function putWornFirst(product: Product, numbers: number[]): number[] {
  const isWorn = (number: number): boolean => {
    const tag = product.photoTags?.[number - 1];
    return tag?.view === 'on_model' && tag.office !== true;
  };
  return [...numbers.filter(isWorn), ...numbers.filter((number) => !isWorn(number))];
}

function planOffer(params: { wornFirst?: boolean; onShoulder?: boolean; mustFit?: FitNeed; offer: JuniorOffer; findProduct: PlanParams['findProduct']; isSent: PlanParams['isSent'] }): CheckedOffer | null {
  const product = params.findProduct(params.offer.article);
  const colour = product ? findOfferColour({ product, wanted: params.offer.colour, text: params.offer.text }) : undefined;
  if (!product || !colour) return null;
  if (params.mustFit && !fitsIn(product, params.mustFit)) return null;
  const clean = dropPlaceholders({ ...EMPTY_REPLY, text: params.offer.text });
  if (clean.handoff !== 'none') return null;
  const found = photosOfColour(product, colourWord(colour.variant));
  const worn = params.wornFirst ? putWornFirst(product, found) : found;
  const photos = params.onShoulder ? putStrapFirst(product, worn) : worn;
  const photoNumber = photos.find((number) => !params.isSent(photoMark(product, number))) ?? null;
  return { text: correctOfferPrice({ text: dropUnfoundedDetails({ text: sayRealLeather({ text: clean.text, names: product.names }), product }), product, colour }), product, photoNumber, wasShown: photos.some((number) => params.isSent(photoMark(product, number))) };
}

/**
 * The bags to suggest, checked by code: the model and colour are in stock, and the photo is picked from the tags, not by the
 * language model. A bag with no photo to show is dropped while another one has it (owner, 2026-12-28: «если она что-то
 * предлагает, пусть сразу отправляет фотографии»).
 */
export function planOffers(params: PlanParams): PlannedOffer[] {
  const planned = params.offers.map((offer) => planOffer({ ...params, offer })).filter((offer): offer is CheckedOffer => offer !== null);
  const unique = planned.filter((offer, index) => planned.findIndex((other) => other.product.key === offer.product.key && other.photoNumber === offer.photoNumber) === index);
  const withPhoto = unique.filter((offer) => offer.photoNumber !== null);
  // «А є ще?» once brought back a bag she had just seen (rehearsal, 2026-12-29).
  const fresh = withPhoto.filter((offer) => !offer.wasShown);
  const best = [fresh, withPhoto, unique].find((list) => list.length > 0) ?? [];
  const isClear = (offer: CheckedOffer): boolean => offer.photoNumber !== null && showsStrap(offer.product, offer.photoNumber);
  const ordered = params.onShoulder ? [...best.filter(isClear), ...best.filter((offer) => !isClear(offer))] : best;
  return ordered.slice(0, MAX_SHOWN).map(({ text, product, photoNumber }) => ({ text, product, photoNumber }));
}
