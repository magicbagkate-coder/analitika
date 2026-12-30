import type { ProductLookup } from './junior-goods-tools';
import type { JuniorOffer } from './junior-offers';

type CheckParams = { offers: JuniorOffer[]; lookup: ProductLookup; /** The cards of the bags already suggested in this talk. */ offeredModels?: string };

const KEY_LINE = 'Ключ моделі: ';

const keysOf = (cards: string): string[] => cards.split('\n').filter((line) => line.startsWith(KEY_LINE)).map((line) => line.slice(KEY_LINE.length).trim().toUpperCase());

/**
 * What to tell the language model when none of the bags it suggests can be shown; null when at least one can. On «покажіть ще» it once
 * gave the article «X», another time only big bags after «а менша є?», and once the bags she had just seen (rehearsals, 2026-12-30).
 */
export function describeUnusableOffers(params: CheckParams): string | null {
  const { offers, lookup } = params;
  const shown = keysOf(params.offeredModels ?? '');
  const isNew = (article: string): boolean => !shown.includes(article.toUpperCase()) && keysOf(lookup({ query: article, mustFit: true })).includes(article.toUpperCase());
  if (offers.length === 0 || offers.some((offer) => isNew(offer.article))) return null;
  const fitting = lookup({ query: offers.map((offer) => offer.text).join(' '), mustFit: true }).split('\n\n').filter((card) => !keysOf(card).some((key) => shown.includes(key)));
  if (fitting.length === 0) return null;
  const why = 'їх немає в наявності, вони не того виду (рюкзак чи сумка) або розміру, який просить клієнтка, або вона їх щойно бачила';
  return `ПОМИЛКА, клієнтці нічого не надіслано: ${offers.map((offer) => offer.article).join(', ')} — ${why}. Дай ще раз send_reply з offers лише з цих моделей (або знайди інші через search_products):\n\n${fitting.join('\n\n')}`;
}
