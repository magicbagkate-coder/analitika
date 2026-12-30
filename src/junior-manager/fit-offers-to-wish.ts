import type { JuniorOffer } from '../claude/junior-offers';
import type { JuniorReply } from '../claude/junior-reply-shared';

import { readMarkdownWish } from './markdown-wish';
import { readFitNeed } from './must-fit';
import { isFestive } from './occasion';
import { latestColours, ownColours } from './offer-colour';
import { wantsOnShoulder } from './shoulder-wish';

const BACKPACK = /рюкзак/i;
const BAG = /сум(к|оч)|клатч|шоп+ер|крос+бод/i;
const BIG_BAG = /шоп+ер|тоут|саквояж|рюкзак/i;
const SMALL_BAG = /клатч|міні|маленьк|невелик|компактн|сумочк[аиу]? через плече/i;

const keepSome = (offers: JuniorOffer[], fits: (offer: JuniorOffer) => boolean): JuniorOffer[] => {
  const fitting = offers.filter(fits);
  return fitting.length > 0 ? fitting : offers;
};

/** A shopper for a party and a suede clutch for a laptop were both suggested (rehearsal, 2026-12-29). */
function isWrongKind(offer: JuniorOffer, clientText: string): boolean {
  const need = readFitNeed(clientText);
  if (need && !need.isSmall) return SMALL_BAG.test(offer.text);
  return isFestive(clientText) && !BIG_BAG.test(clientText) && BIG_BAG.test(offer.text);
}

/** «Біла, бежева чи сіра» deserves a bag of each colour: two white ones went out first (owner's test, 2026-12-29). */
function mixColours(offers: JuniorOffer[]): JuniorOffer[] {
  const colourOf = (offer: JuniorOffer): unknown => ownColours(offer.text)[0];
  const isFirst = (offer: JuniorOffer, index: number): boolean => offers.findIndex((other) => colourOf(other) === colourOf(offer)) === index;
  return [...offers.filter(isFirst), ...offers.filter((offer, index) => !isFirst(offer, index))];
}

/**
 * Drops suggestions of another colour or kind, and backpacks when she asked for a bag, while a better one is left: on «сіра сумка, містка»
 * two backpacks and a black shopper went out (rehearsal, 2026-12-28).
 */
export function fitOffersToWish(params: { reply: JuniorReply; clientText: string }): JuniorReply {
  const { reply, clientText } = params;
  const offers = reply.offers ?? [];
  if (offers.length === 0) return reply;
  const wanted = latestColours(clientText);
  const isWantedColour = (offer: JuniorOffer): boolean => {
    const own = ownColours(offer.text);
    return own.length === 0 || wanted.length === 0 || own.some((colour) => wanted.includes(colour));
  };
  const ofColour = keepSome(offers, isWantedColour);
  const wantsBag = BAG.test(clientText) && !BACKPACK.test(clientText);
  const wantsBackpack = BACKPACK.test(clientText) && !BAG.test(clientText);
  const ofKind = wantsBag || wantsBackpack ? keepSome(ofColour, (offer) => BACKPACK.test(offer.text) === wantsBackpack) : ofColour;
  const fitting = keepSome(ofKind, (offer) => !isWrongKind(offer, clientText));
  return { ...reply, isFestive: isFestive(clientText), onShoulder: wantsOnShoulder(clientText), mustFit: readFitNeed(clientText) ?? undefined, markdown: readMarkdownWish(clientText), offers: wanted.length > 1 ? mixColours(fitting) : fitting };
}
