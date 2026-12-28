import type { RealExchange } from './shop-data.types';

type SearchParams = { exchanges: RealExchange[]; clientText: string; limit: number };

const STOP_WORDS = new Set(['the', 'і', 'й', 'та', 'а', 'але', 'що', 'це', 'як', 'чи', 'є', 'на', 'в', 'у', 'з', 'до', 'для', 'по', 'мені', 'вам', 'вас', 'будь', 'ласка', 'дякую']);
const DISCOUNT = /знижк|скидк/i;
const PROMO = /20\s?%|50\s?%/;
const HOLD = /бронюв|заброн|притрим|відклад/i;
/** The shop has had paid gift wrapping since 2026-12-23: the old «немає» answers are out of date. */
const NO_GIFT_WRAP = /подарунков[а-яіїє]*\s+(пакуван|упакув|упаков)[^.!?]*(не передбач|немає|нема|не маємо)/i;
/** A destination, not a material or a style: «у Німеччину», «до Польщі», but not «італійська шкіра». */
const DESTINATION = /(?:^|[^а-яіїєґ])(?:в|у|до|для|во)\s+(німеч|герман|польщ|польш|чехі|чехи|італі|итали|іспані|испани|франці|франци|англі|англи|британ|сша|америк|канад|австрі|австри|швейцар|словач|румун|молдов|литв|латві|латви|естоні|эстони|ізраїл|израил|ірланд|ирланд|нідерланд|голланд|бельг|португал|туреч|турци|болгар|угорщ|венгри|норвег|швеці|швеци|дані[юї]|фінлянд|финлянд)/gi;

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
  if (HOLD.test(exchange.manager) || NO_GIFT_WRAP.test(exchange.manager)) return false;
  return !DISCOUNT.test(exchange.manager) || PROMO.test(exchange.manager);
}

/** Another client's country must not leak into the answer: «доставка за кордон є?» was once answered about Germany (owner, 2026-12-23). */
function namesForeignCountry(params: { exchange: RealExchange; clientText: string }): boolean {
  const asked = params.clientText.toLowerCase();
  return [...params.exchange.manager.matchAll(DESTINATION)].some((match) => !asked.includes(match[1].toLowerCase()));
}

/**
 * The real exchanges whose client message is closest to what the client wrote now (owner, 2026-12-10: «обучи её лучше» —
 * answer like our managers did in the very same situation). Word overlap, deals that ended in an order first.
 */
export function findSimilarReplies(params: SearchParams): RealExchange[] {
  const exchanges = params.exchanges.filter((exchange) => isSafe(exchange) && !namesForeignCountry({ exchange, clientText: params.clientText }));
  return rankByClientText({ ...params, exchanges });
}

/** The ideal answers were already checked against today's rules (paid booking included), so only the closeness matters. */
export function findGoldenAnswers(params: SearchParams): RealExchange[] {
  return rankByClientText(params);
}

function rankByClientText(params: SearchParams): RealExchange[] {
  const query = stems(params.clientText);
  if (query.size === 0) return [];
  const seen = new Set<string>();
  return params.exchanges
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

/** Owner, 2026-12-10: «обучи её лучше» — the real answers of our managers to the closest client messages. */
export function describeSimilarReplies(found: RealExchange[]): string {
  if (found.length === 0) return '';
  const lines = found.map((item) => `Клієнтка: ${item.client}\nМенеджерка: ${item.manager}`).join('\n\n');
  return `ЯК НАШІ НАЙКРАЩІ МЕНЕДЖЕРИ ВІДПОВІДАЛИ НА СХОЖЕ (реальні продажі). Відповідай у такому ж стилі й довжині, трохи влучніше; факти — тільки з даних:\n${lines}\n\n`;
}
