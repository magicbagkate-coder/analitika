import type { JuniorReply } from '../claude/junior-reply-shared';

import { normalizeArticle } from '../touch-articles/normalize-article';

/** She means one particular bag that we have not recognised: any «suggestion» would be someone else's bag. */
const PARTICULAR_BAG = /продублю|(з|із|в|у|на)\s+(допис|відео|реклам|сторіс|рілс|пост)|(^|[^а-яіїєґ])(ця|цю|цієї|цій|цей|цього|эта|эту|этой|этот|этого)(?![а-яіїєґ])|(яка|какая)\s+(її\s+)?(ціна|цена|вартість)|скільки коштує|сколько стоит/i;

const ASK_WHICH_BAG = 'Підкажіть, будь ласка, назву або ціну з допису, щоб я одразу надіслала фото і всі деталі 🌸';

export type GuardedReply = { reply: JuniorReply; stripped: boolean };

/**
 * The code-level guard against a made-up bag (owner, 2026-12-14, blind test: a model with no card sent photos of
 * someone else's backpack). While the chat has no known model and no recognised one, a reply may not send photos or
 * fix a model — unless the client herself wrote that article. The text is kept; the rules ask it not to name a model.
 * Suggestions for her choice (offers) and bags already offered in this chat pass: they once lost their photos here (owner, 2026-12-28).
 */
export function guardUnknownModel(params: { reply: JuniorReply; modelKnown: boolean; clientText: string; offeredKeys?: string[] }): GuardedReply {
  const { reply, modelKnown } = params;
  if (modelKnown) return { reply, stripped: false };
  const offeredKeys = params.offeredKeys ?? [];
  const written = normalizeArticle(params.clientText);
  const named = (key: string): boolean => offeredKeys.some((offered) => offered.toUpperCase() === key.toUpperCase()) || (key.length > 0 && normalizeArticle(key).length >= 3 && written.includes(normalizeArticle(key)));
  const keepPhotos = named(reply.photosArticle);
  const keepModel = named(reply.modelKey);
  const offers = (reply.offers ?? []).filter((offer) => offeredKeys.length > 0 || !PARTICULAR_BAG.test(params.clientText) || named(offer.article));
  const lostOffers = offers.length < (reply.offers ?? []).length;
  const stripped = lostOffers || (reply.photosArticle !== '' && !keepPhotos) || (reply.modelKey !== '' && !keepModel);
  return {
    reply: { ...reply, ...(reply.offers ? { offers } : {}), ...(lostOffers && offers.length === 0 ? { text: ASK_WHICH_BAG, question: '' } : {}), photosArticle: keepPhotos ? reply.photosArticle : '', photoNumbers: keepPhotos ? reply.photoNumbers : [], modelKey: keepModel ? reply.modelKey : '' },
    stripped,
  };
}
