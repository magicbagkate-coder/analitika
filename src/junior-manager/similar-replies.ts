import type { RealExchange } from './shop-data.types';

const STOP_WORDS = new Set(['the', 'і', 'й', 'та', 'а', 'але', 'що', 'це', 'як', 'чи', 'є', 'на', 'в', 'у', 'з', 'до', 'для', 'по', 'мені', 'вам', 'вас', 'будь', 'ласка', 'дякую']);
const DISCOUNT = /знижк|скидк/i;
const PROMO = /20\s?%|50\s?%/;
const HOLD = /бронюв|заброн|притрим|відклад/i;

const stems = (text: string): Set<string> =>
  new Set(
    text
      .toLowerCase()
      .split(/[^a-zа-яіїєґ0-9']+/i)
      .filter((word) => word.length >= 3 && !STOP_WORDS.has(word))
      .map((word) => (word.length > 5 ? word.slice(0, word.length - 2) : word)),
  );

/** Answers that break today's rules (discounts beyond the two promos, holds) are never shown as a model to follow. */
function isSafe(exchange: RealExchange): boolean {
  if (HOLD.test(exchange.manager)) return false;
  return !DISCOUNT.test(exchange.manager) || PROMO.test(exchange.manager);
}

/**
 * The real exchanges whose client message is closest to what the client wrote now (owner, 2026-12-10: «обучи её лучше» —
 * answer like our managers did in the very same situation). Word overlap, deals that ended in an order first.
 */
export function findSimilarReplies(params: { exchanges: RealExchange[]; clientText: string; limit: number }): RealExchange[] {
  const query = stems(params.clientText);
  if (query.size === 0) return [];
  const seen = new Set<string>();
  return params.exchanges
    .filter(isSafe)
    .map((exchange) => {
      const words = stems(exchange.client);
      const shared = [...query].filter((word) => words.has(word)).length;
      const score = shared === 0 ? 0 : shared / Math.sqrt(words.size + 1) + (exchange.fromOrder ? 0.2 : 0);
      return { exchange, score };
    })
    .filter((item) => item.score > 0)
    .sort((first, second) => second.score - first.score)
    .filter((item) => !seen.has(item.exchange.manager) && Boolean(seen.add(item.exchange.manager)))
    .slice(0, params.limit)
    .map((item) => item.exchange);
}
