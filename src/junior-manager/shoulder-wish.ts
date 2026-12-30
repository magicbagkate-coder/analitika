import type { Product } from './shop-data.types';

const ON_SHOULDER = /(?:через|на) плеч[еіо]|крос+бод|на (?:довг[а-яіїєґ]+ )?рем(?:ін|н|еш)|(?:довг|длинн)[а-яіїєґ]+ рем(?:ін|ен|еш)/i;
const IN_HAND = /[ву] рук[уиі]|[ву] руц[іи]|в руке/i;
/** Below it the strap is not on the shoulder in the photo (62 photos compared by eye, 2026-12-30). */
const STRAP_SEEN_FROM = -6;

/** Her latest word about how she wears a bag; `clientText` is newest first, « / » between the messages. */
export function wantsOnShoulder(clientText: string): boolean {
  const latest = clientText.split(' / ').find((message) => ON_SHOULDER.test(message) || IN_HAND.test(message)) ?? '';
  return ON_SHOULDER.test(latest);
}

const strapScore = (product: Product, number: number): number => product.photoTags?.[number - 1]?.strapScore ?? -Infinity;

export const showsStrap = (product: Product, number: number): boolean => strapScore(product, number) >= STRAP_SEEN_FROM;

/** «Я просила через плече, як мені по цих фото зрозуміти?» — she was shown a clutch held in a hand (owner's test, 2026-12-30). */
export function putStrapFirst(product: Product, numbers: number[]): number[] {
  const worn = numbers.filter((number) => showsStrap(product, number)).sort((first, second) => strapScore(product, second) - strapScore(product, first));
  return [...worn, ...numbers.filter((number) => !worn.includes(number))];
}
