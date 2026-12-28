import type { JuniorOffer } from '../claude/junior-offers';
import type { JuniorReply } from '../claude/junior-reply-shared';

import { colourFamilies } from './offer-colour';

const BACKPACK = /рюкзак/i;
const BAG = /сум(к|оч)|клатч|шоп+ер|крос+бод/i;

const keepSome = (offers: JuniorOffer[], fits: (offer: JuniorOffer) => boolean): JuniorOffer[] => {
  const fitting = offers.filter(fits);
  return fitting.length > 0 ? fitting : offers;
};

/**
 * Drops suggestions of another colour, and backpacks when she asked for a bag, while a better one is left: on «сіра сумка, містка»
 * two backpacks and a black shopper went out (rehearsal, 2026-12-28).
 */
export function fitOffersToWish(params: { reply: JuniorReply; clientText: string }): JuniorReply {
  const { reply, clientText } = params;
  const offers = reply.offers ?? [];
  if (offers.length === 0) return reply;
  const wanted = colourFamilies(clientText);
  const isWantedColour = (offer: JuniorOffer): boolean => {
    const first = colourFamilies(offer.text)[0];
    return first === undefined || wanted.length === 0 || wanted.includes(first);
  };
  const ofColour = keepSome(offers, isWantedColour);
  const wantsBag = BAG.test(clientText) && !BACKPACK.test(clientText);
  return { ...reply, offers: wantsBag ? keepSome(ofColour, (offer) => !BACKPACK.test(offer.text)) : ofColour };
}
