import type { FitNeed } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';

type LaptopSide = FitNeed & { upTo: number };

const LAPTOP = /ноут|лептоп|макбук|mac\s?book|laptop/i;
const PAPERS = /[аa]\s?4(?!\d)|документ/i;
const SMALL = /(?:маленьк|невелик|невеличк|небольш|компактн)[а-яіїєґ]*(?![а-яіїєґ]|\s+(?:питан|вопрос|знижк|скидк|дитин|доньк|доч|подарун|нюанс))|міні(?![а-яіїєґ])|мини(?![а-яіїєґ])|менш(?:а|у|ий|ої|е)(?![а-яіїєґ])|поменьше|не (?:дуже |очень )?(?:велик|больш(?:ая|ую|ой))|завелик|(?:надто|занадто|слишком) (?:велик|больш(?:ая|ую|ой))/i;
/** A word about the size that sets no limit: a clutch may be long, «дуже велика» may be praise or a complaint. */
const UNCLEAR = /клатч|дуже (?:велик|маленьк)|очень (?:больш|маленьк)|(?:не|надто|занадто|слишком) (?:маленьк|невелик|невеличк)/i;
const ROOMY = /містк|вместительн|вмістк|простор|об['’]?[єе]мн|побільше|побольше|більш(?:а|у|ий|ої)(?![а-яіїєґ])|больш(?:ая|ую|ой)(?![а-яіїєґ])|велик(?:а|у|ий|ої|ого|і)(?![а-яіїєґ])(?!\s+(?:подяк|дяк|знижк|різниц|вибір))/i;
const LOOKS_ROOMY = /об['’]?[єе]мн|велик[а-яіїєґ]* (?:дорожн|сумка|шоп)|містк|шоп+ер|тоут|саквояж|дорожн/i;
const LOOKS_SMALL = /клатч|гаман|портмоне|бананк|невелик|компактн/i;
const SMALL_BACKPACK_LOOK = /міні|невелик|компактн|маленьк|менш/i;
const INCHES = /(1[0-8](?:[.,]\d)?)\s*(?:["″”]|''|дюйм|inch)/i;
/** «15.6» answers «На скільки дюймів у Вас ноутбук?»; «15 см» and «1500 грн» do not. */
const BARE_INCHES = /(?<![\d.,/])(1[1-8](?:[.,]\d)?)(?![\d/]|[.,]\d|\s*(?:см|грн|тис|:|×|x))/i;

/** The bag's sides in cm for a laptop with this screen: the laptop itself and about a centimetre around it. */
const LAPTOPS: LaptopSide[] = [
  { upTo: 13.9, long: 33, short: 23 },
  { upTo: 14.9, long: 34, short: 24 },
  { upTo: 16.4, long: 37, short: 25 },
  { upTo: 18.9, long: 41, short: 28 },
];
/** Not told: most laptops are 15.6. */
const USUAL_INCHES = 15.6;
const PAPER_SIDES: FitNeed = { long: 32, short: 23 };
/** A big barrel bag 37x21 is roomy as well, a baguette 32x17 is not. */
const ROOMY_SIDES: FitNeed = { long: 32, short: 21, isRoomy: true };
/** On «а менша є?» a bag 35 cm wide was shown (rehearsal, 2026-12-30). */
const SMALL_SIDES: FitNeed = { long: 30, short: 23, isSmall: true };
/** A small city backpack is taller than a small bag. */
const SMALL_BACKPACK: FitNeed = { long: 33, short: 28, isSmall: true };
/** By the measures of a bag not one leather backpack was roomy, and a shopper went out as a backpack (owner's test, 2026-12-30). */
const ROOMY_BACKPACK = { long: 30, short: 25 };

const isBackpackName = (product: Product): boolean => /рюкзак/i.test(product.names.join(' '));

export const wantsLaptop = (text: string): boolean => LAPTOP.test(text);

export function readInches(text: string): number | null {
  const found = INCHES.exec(text)?.[1] ?? (wantsLaptop(text) ? BARE_INCHES.exec(text)?.[1] : undefined);
  return found ? Number(found.replace(',', '.')) : null;
}

/** What has to fit in, from everything she wrote (the newest message first): under «під ноутбук» a small barrel bag went out (owner's test, 2026-12-29). */
export function readFitNeed(clientText: string): FitNeed | null {
  // «Покажіть ще» says nothing of the size: her latest word about it still holds (rehearsal, 2026-12-29).
  const latest = clientText.split(' / ').find((message) => [SMALL, UNCLEAR, LAPTOP, PAPERS, ROOMY].some((said) => said.test(message))) ?? '';
  if (!LAPTOP.test(latest) && !PAPERS.test(latest)) {
    if (UNCLEAR.test(latest) || (SMALL.test(latest) && ROOMY.test(latest.replace(SMALL, '')))) return null;
    if (SMALL.test(latest)) return SMALL_SIDES;
  }
  if (LAPTOP.test(clientText)) {
    const inches = readInches(clientText) ?? USUAL_INCHES;
    const sides = LAPTOPS.find((laptop) => inches <= laptop.upTo) ?? LAPTOPS[LAPTOPS.length - 1];
    return { long: sides.long, short: sides.short, inches };
  }
  if (PAPERS.test(clientText)) return PAPER_SIDES;
  return ROOMY.test(clientText) ? ROOMY_SIDES : null;
}

function looksRoomy(product: Product): boolean {
  const described = [...product.names, product.look ?? ''].join(' ');
  if (isBackpackName(product)) return !SMALL_BACKPACK_LOOK.test(described);
  return LOOKS_ROOMY.test(described) && !LOOKS_SMALL.test(described);
}

function readSides(product: Product): number[] | null {
  const sides = ['ширина', 'висота'].map((name) => Number(new RegExp(`${name} (\\d+(?:[.,]\\d+)?)`).exec(product.size ?? '')?.[1]?.replace(',', '.')));
  return sides.some(Number.isNaN) ? null : sides.sort((first, second) => second - first);
}

function isSmallBag(product: Product): boolean {
  const described = [...product.names, product.look ?? ''].join(' ');
  const sides = readSides(product);
  if (sides === null) return LOOKS_SMALL.test(described) && !LOOKS_ROOMY.test(described);
  const largest = isBackpackName(product) ? SMALL_BACKPACK : SMALL_SIDES;
  return sides[0] <= largest.long && sides[1] <= largest.short;
}

/** «Ноутбук до 15″» on the shop site beats the outside measures: the pocket is made for it. */
const promisedInches = (product: Product): number => Number(/ноутбук\S*\s+до\s+(\d+(?:[.,]\d)?)/i.exec(product.features ?? '')?.[1]?.replace(',', '.') ?? 0);

/** For a laptop or papers only a bag with a known size counts: «напевно вміститься» is not an answer. */
export function fitsIn(product: Product, need: FitNeed): boolean {
  if (need.isSmall) return isSmallBag(product);
  if (Math.floor(need.inches ?? Infinity) <= promisedInches(product)) return true;
  const sides = readSides(product);
  if (sides === null) return need.isRoomy === true && looksRoomy(product);
  const least = need.isRoomy && isBackpackName(product) ? ROOMY_BACKPACK : need;
  return sides[0] >= least.long && sides[1] >= least.short;
}

/** A line of the model's card, so that Alina answers «чи вміститься ноутбук?» by the measures and not by the look. */
export function describeCapacity(product: Product): string {
  if (promisedInches(product) > 0) return `Вміщає: ноутбук до ${promisedInches(product)} дюймів і документи А4.`;
  if (readSides(product) === null) return '';
  const largest = [...LAPTOPS].reverse().find((laptop) => fitsIn(product, { long: laptop.long, short: laptop.short }));
  if (largest) return `Вміщає (пораховано за розміром): ноутбук до ${largest.upTo === 16.4 ? '15,6' : Math.floor(largest.upTo)} дюймів і документи А4.`;
  return fitsIn(product, PAPER_SIDES) ? 'Вміщає (пораховано за розміром): документи А4; ноутбук — НІ.' : 'Вміщає: ні ноутбук, ні документи А4 НЕ вмістяться — під них цю модель не пропонуй.';
}
