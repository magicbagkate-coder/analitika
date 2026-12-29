import type { JuniorReply } from '../claude/junior-reply-shared';
import type { ConversationTexts } from './conversation-texts';

const SENTENCE_BREAK = /(?<=[.!?…\p{Extended_Pictographic}])\s+/u;
/** A sentence with the price and nothing else: «Вартість 1795 грн.» */
const PRICE_ONLY = /^(?:її |його )?(?:вартість|ціна)\s*[—:-]?\s*(\d[\d\s]*?)\s*грн\s*[.!]?[\s\p{Extended_Pictographic}\uFE0F]*$/iu;
const ABOUT_MONEY = /цін|цена|цену|скільк|сколько|кошт|варт|сто[иі]т|стоим|почем|дорог|дешев|знижк|скидк|оплат|замов|заказ|оформ|беру/i;
const RECENT_MESSAGES = 12;

type DropParams = { reply: JuniorReply; lastClientText: string; said: ConversationTexts; offeredKeys: string[] };

const digits = (text: string): string => text.replace(/\D/g, '');

/** The price stood in the message right above, she asked about the size and got it again (owner's test, 2026-12-29). */
export function dropRepeatedPrice(params: DropParams): JuniorReply {
  const { reply, said } = params;
  if (reply.handoff !== 'none' || reply.sendOrderForm || (reply.offers ?? []).length > 0) return reply;
  if (params.lastClientText.trim().length === 0 || ABOUT_MONEY.test(params.lastClientText)) return reply;
  // A new bag from her photo may cost the same as the one before: its price is news.
  if (said.hasPhoto && !params.offeredKeys.includes(reply.modelKey)) return reply;
  const named = said.shop.slice(0, RECENT_MESSAGES).flatMap((text) => text.match(/\d[\d\s]*грн/g) ?? []).map(digits);
  const sentences = reply.text.split(SENTENCE_BREAK);
  const kept = sentences.filter((sentence) => {
    const price = PRICE_ONLY.exec(sentence.trim())?.[1];
    return !price || !named.includes(digits(price));
  });
  return kept.length === 0 || kept.length === sentences.length ? reply : { ...reply, text: kept.join(' ') };
}
