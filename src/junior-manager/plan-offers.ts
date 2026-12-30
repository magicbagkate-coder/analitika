import type { JuniorOffer } from '../claude/junior-offers';
import type { FitNeed, JuniorReply } from '../claude/junior-reply-shared';
import type { BagKind } from './bag-kind';
import type { MarkdownWish } from './markdown-wish';
import type { Product } from './shop-data.types';

import { isMiscalled, isOfKind } from './bag-kind';
import { dropPlaceholders } from './drop-placeholders';
import { dropUnfoundedDetails } from './drop-unfounded-details';
import { isMarkedDown } from './markdown-price';
import { fitsIn } from './must-fit';
import { findOfferColour } from './offer-colour';
import { correctOfferPrice } from './offer-price';
import { colourWord, photosOfColour } from './photo-menu';
import { sayOneTexture } from './one-texture';
import { sayRealLeather } from './real-leather';
import { putStrapFirst, showsStrap } from './shoulder-wish';

/** An offer ready to go out: its text and the photo number that follows it (null when the model has no photo of that colour). */
export type PlannedOffer = { text: string; product: Product; photoNumber: number | null };

type CheckedOffer = PlannedOffer & { wasShown: boolean; isMarkedDown: boolean };

type PlanParams = { offers: JuniorOffer[]; wornFirst?: boolean; onShoulder?: boolean; mustFit?: FitNeed; markdown?: MarkdownWish; kind?: BagKind | null; /** She compares colours: one model may go out in two of them. */ comparesColours?: boolean; findProduct: (key: string) => Product | null; isSent: (photo: string) => boolean };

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

function planOffer(params: { kind?: BagKind | null; wornFirst?: boolean; onShoulder?: boolean; mustFit?: FitNeed; offer: JuniorOffer; findProduct: PlanParams['findProduct']; isSent: PlanParams['isSent'] }): CheckedOffer | null {
  const product = params.findProduct(params.offer.article);
  const colour = product ? findOfferColour({ product, wanted: params.offer.colour, text: params.offer.text }) : undefined;
  if (!product || !colour) return null;
  if (!isOfKind(product, params.kind ?? null) || isMiscalled(product, params.offer.text)) return null;
  if (params.mustFit && !fitsIn(product, params.mustFit)) return null;
  const clean = dropPlaceholders({ ...EMPTY_REPLY, text: params.offer.text });
  if (clean.handoff !== 'none') return null;
  const found = photosOfColour(product, colourWord(colour.variant));
  const worn = params.wornFirst ? putWornFirst(product, found) : found;
  const photos = params.onShoulder ? putStrapFirst(product, worn) : worn;
  const photoNumber = photos.find((number) => !params.isSent(photoMark(product, number))) ?? null;
  return { isMarkedDown: isMarkedDown(colour.variant), text: correctOfferPrice({ text: dropUnfoundedDetails({ text: sayOneTexture(sayRealLeather({ text: clean.text, names: product.names })), product }), product, colour }), product, photoNumber, wasShown: photos.some((number) => params.isSent(photoMark(product, number))) };
}

/** The lower, the sooner it is shown: a full-price bag, its strap seen when she asks for one, and from the front (owner's test, 2026-12-30). */
function weakness(offer: CheckedOffer, params: PlanParams): number {
  if (offer.photoNumber === null) return 0;
  const cheaper = offer.isMarkedDown && params.markdown !== 'any' ? 4 : 0;
  const strapless = params.onShoulder && !showsStrap(offer.product, offer.photoNumber) ? 2 : 0;
  return cheaper + strapless + (offer.product.photoTags?.[offer.photoNumber - 1]?.view === 'side' ? 1 : 0);
}

/**
 * The bags to suggest, checked by code: the model and colour are in stock, and the photo is picked from the tags, not by the
 * language model. A bag with no photo to show is dropped while another one has it (owner, 2026-12-28: «если она что-то
 * предлагает, пусть сразу отправляет фотографии»).
 */
export function planOffers(params: PlanParams): PlannedOffer[] {
  const planned = params.offers.map((offer) => planOffer({ ...params, offer })).filter((offer): offer is CheckedOffer => offer !== null && !(offer.isMarkedDown && params.markdown === 'none'));
  const unique = planned.filter((offer, index) => planned.findIndex((other) => other.product.key === offer.product.key && other.photoNumber === offer.photoNumber) === index);
  const withPhoto = unique.filter((offer) => offer.photoNumber !== null);
  // «А є ще?» once brought back a bag she had just seen (rehearsal, 2026-12-29).
  const fresh = withPhoto.filter((offer) => !offer.wasShown);
  const best = [fresh, withPhoto, unique].find((list) => list.length > 0) ?? [];
  const sorted = [...best].sort((first, second) => weakness(first, params) - weakness(second, params));
  // One shopper in two colours was all the choice she got (owner's test, 2026-12-30).
  const ordered = params.comparesColours ? sorted : sorted.filter((offer, index) => sorted.findIndex((other) => other.product.key === offer.product.key) === index);
  return ordered.slice(0, MAX_SHOWN).map(({ text, product, photoNumber }) => ({ text, product, photoNumber }));
}
