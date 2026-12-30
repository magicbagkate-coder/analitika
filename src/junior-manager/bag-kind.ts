import type { Product } from './shop-data.types';

export type BagKind = 'backpack' | 'bag';

const BACKPACK = /рюкзак/i;
const BAG = /сум(?:к|о[кч])|клатч|шоп+ер|крос+бод/i;
/** «Рюкзак-сумка» is a backpack; «сумку або рюкзак» leaves the choice to us. */
const BACKPACK_BAG = /рюкзак[-\s]?сумк[а-яіїєґ]*|сумк[а-яіїєґ]*-рюкзак[а-яіїєґ]*/gi;
const TEXTILE = /текстил|поліест|нейлон/i;
const LEATHER = /шкір|кож[аеиіу]/i;

const joinedNames = (product: Product): string => product.names.join(' ');

/** The kind by the name in 1С, not by the words of the language model. */
export const isBackpack = (product: Product): boolean => BACKPACK.test(joinedNames(product));

/** What she is looking for by her latest word about it (`clientText` is newest first); null when she named both or neither. */
export function readBagKind(clientText: string): BagKind | null {
  const latest = clientText.split(' / ').map((message) => message.replace(BACKPACK_BAG, 'рюкзак')).find((message) => BACKPACK.test(message) || BAG.test(message)) ?? '';
  if (BACKPACK.test(latest) === BAG.test(latest)) return null;
  return BACKPACK.test(latest) ? 'backpack' : 'bag';
}

export const isOfKind = (product: Product, kind: BagKind | null): boolean => kind === null || isBackpack(product) === (kind === 'backpack');

/** A shopper went out as «шкіряний рюкзак» (owner's test, 2026-12-30): what the text calls the bag must agree with 1С. */
export const isMiscalled = (product: Product, text: string): boolean => BACKPACK.test(text) && !isBackpack(product);

/** «Бажано шкіра»: textile with leather trim is not a leather bag. */
export const wantsLeather = (clientText: string): boolean => LEATHER.test(clientText);

export const isLeatherBag = (product: Product): boolean => LEATHER.test(joinedNames(product)) && !TEXTILE.test(joinedNames(product));
