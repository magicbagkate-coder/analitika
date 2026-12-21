/** Bag kinds as 1С names them («рюкзак-сумка», «клатч», «трапец», «бочонок», «шопер», «лод», «дор» …). */
const BAG_WORDS = /сумк|сумоч|рюкзак|клатч|трап|бочон|бочен|портф|планшет|шоп+ер|лодоч|бананк|кісет|кисет|мешоч|дорожн|тоут|багет|саквояж|кр[оі]сб|хобо|торб|мес+енджер|ділов|делов/i;

/** Short forms only as whole words: «лод» (лодочка), «дор» (дорожня сумка). \b does not work with Cyrillic. */
const BAG_SHORT = /(^|[^а-яіїєґё])(лод|дор)([^а-яіїєґё]|$)/i;

/**
 * Whether a 1С item is a bag or a backpack: the owner keeps belts, umbrellas, shoes, wallets, gloves and suitcases out of the
 * product tables (2026-12-21).
 */
export function isBag(name: string): boolean {
  return BAG_WORDS.test(name) || BAG_SHORT.test(name);
}
