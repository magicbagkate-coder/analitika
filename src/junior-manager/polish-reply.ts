import type { JuniorReply } from '../claude/junior-reply-shared';
import type { ConversationTexts } from './conversation-texts';
import type { Product } from './shop-data.types';

import { answerUnknownPhoto } from './answer-unknown-photo';
import { askForeignAddress } from './ask-foreign-address';
import { askWhatIsWrong } from './ask-what-is-wrong';
import { closeReadyClient, countOrderOffers } from './close-ready-client';
import { confirmCandidate } from './confirm-candidate';
import { correctDispatchDay } from './correct-dispatch-day';
import { dropDeliveryPrice } from './drop-delivery-price';
import { dropKnownQuestion } from './drop-known-question';
import { dropPlaceholders } from './drop-placeholders';
import { dropRepeatedPrice } from './drop-repeated-price';
import { dropStockPromise } from './drop-stock-promise';
import { explainDiscount } from './explain-discount';
import { dropUnclearPronoun } from './drop-unclear-pronoun';
import { finishOrder } from './finish-order';
import { fitOffersToWish } from './fit-offers-to-wish';
import { guardUnknownModel } from './guard-unknown-model';
import { askBeforeOffering } from './leading-question';
import { asksSize } from './size-question';
import { wordSizes } from './size-words';
import { likesBag, softenEarlyClose } from './soften-early-close';

/** `candidate`: the bag the recognition took her new photo for, but not surely. */
type PolishParams = { written: JuniorReply; candidate: Product | null; modelKnown: boolean; offeredKeys: string[]; said: ConversationTexts; lastClientText: string };

/** The owner's rules that the prompt alone did not hold, applied in order to what Alina wrote. `stripped`: she named a bag nobody identified. */
export function polishReply(params: PolishParams): { reply: JuniorReply; stripped: boolean } {
  const { modelKnown, offeredKeys, said, lastClientText } = params;
  if (params.candidate && (params.written.offers ?? []).length === 0) return { reply: confirmCandidate({ reply: params.written, candidate: params.candidate }), stripped: false };
  const hasOffered = offeredKeys.length > 0;
  // Once bags were shown, the talk is about those and not about her first photo.
  const photoUnresolved = said.hasPhoto && !modelKnown && !hasOffered;
  const guarded = guardUnknownModel({ reply: dropUnclearPronoun(dropPlaceholders(params.written)), modelKnown, offeredKeys, clientText: lastClientText });
  const checked = answerUnknownPhoto({ reply: guarded.reply, photoUnresolved, clientText: lastClientText, shopTexts: said.shop });
  // Her photo already shows the kind of bag: a question about the colour and the size is for a talk without one.
  const asked = askBeforeOffering({ reply: checked, clientText: said.client, shopTexts: said.shop, hasOffered, modelKnown: modelKnown || said.hasPhoto });
  const addressed = askForeignAddress({ reply: asked, clientText: said.client, lastClientText, shopTexts: said.shop });
  const softened = softenEarlyClose({ reply: fitOffersToWish({ reply: addressed, clientText: said.client }), clientText: said.client, lastClientText });
  const closed = closeReadyClient({ reply: dropKnownQuestion({ reply: dropStockPromise(softened), clientText: said.client, lastClientText, shopTexts: said.shop, bagKnown: modelKnown || hasOffered }), clientText: said.client, lastClientText, shopTexts: said.shop, modelKnown });
  const dated = correctDispatchDay({ reply: closed, lastClientText, now: new Date() });
  const finished = finishOrder({ reply: dropRepeatedPrice({ reply: dated, lastClientText, said, offeredKeys }), lastClientText, wasOffered: countOrderOffers(said.shop) > 0 });
  const cleared = askWhatIsWrong({ reply: wordSizes(dropDeliveryPrice(finished)), lastClientText, shopTexts: said.shop, hasOffered });
  const explained = explainDiscount({ reply: cleared, lastClientText, shopTexts: said.shop, hasOffered });
  return { reply: { ...explained, showInside: asksSize(lastClientText) || (hasOffered && likesBag(lastClientText)) }, stripped: guarded.stripped };
}
