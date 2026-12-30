import type { FitNeed } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';

type LaptopSide = FitNeed & { upTo: number };

const LAPTOP = /ноут|лептоп|макбук|mac\s?book|laptop/i;
const PAPERS = /[аa]\s?4(?!\d)|документ/i;
const SMALL = /клатч|маленьк|невелик|невеличк|небольш|компактн|міні(?![а-яіїєґ])|мини(?![а-яіїєґ])|менш(?:а|у|ий|ої|е)(?![а-яіїєґ])|поменьше|(?:не|не дуже|не очень|дуже|надто|занадто|слишком|очень)\s+(?:велик|больш(?:ая|ую|ой)|містк)|завелик/i;
const ROOMY = /містк|вместительн|вмістк|простор|об['’]?[єе]мн|побільше|побольше|більш(?:а|у|ий|ої)(?![а-яіїєґ])|больш(?:ая|ую|ой)(?![а-яіїєґ])|велик(?:а|у|ий|ої|ого|і)(?![а-яіїєґ])(?!\s+(?:подяк|дяк|знижк|різниц|вибір))/i;
const LOOKS_ROOMY = /об['’]?[єе]мн|велик[а-яіїєґ]* (?:дорожн|сумка|шоп)|містк|шоп+ер|тоут|саквояж|дорожн/i;
const LOOKS_SMALL = /клатч|гаман|портмоне|бананк|невелик|компактн/i;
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

export const wantsLaptop = (text: string): boolean => LAPTOP.test(text);

export function readInches(text: string): number | null {
  const found = INCHES.exec(text)?.[1] ?? (wantsLaptop(text) ? BARE_INCHES.exec(text)?.[1] : undefined);
  return found ? Number(found.replace(',', '.')) : null;
}

/** What has to fit in, from everything she wrote (the newest message first): under «під ноутбук» a small barrel bag went out (owner's test, 2026-12-29). */
export function readFitNeed(clientText: string): FitNeed | null {
  // «Покажіть ще» says nothing of the size: her latest word about it still holds (rehearsal, 2026-12-29).
  const latest = clientText.split(' / ').find((message) => [SMALL, LAPTOP, PAPERS, ROOMY].some((said) => said.test(message))) ?? '';
  if (SMALL.test(latest) && !LAPTOP.test(latest) && !PAPERS.test(latest)) return null;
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
  return LOOKS_ROOMY.test(described) && !LOOKS_SMALL.test(described);
}

function readSides(product: Product): number[] | null {
  const sides = ['ширина', 'висота'].map((name) => Number(new RegExp(`${name} (\\d+(?:[.,]\\d+)?)`).exec(product.size ?? '')?.[1]?.replace(',', '.')));
  return sides.some(Number.isNaN) ? null : sides.sort((first, second) => second - first);
}

/** «Ноутбук до 15″» on the shop site beats the outside measures: the pocket is made for it. */
const promisedInches = (product: Product): number => Number(/ноутбук\S*\s+до\s+(\d+(?:[.,]\d)?)/i.exec(product.features ?? '')?.[1]?.replace(',', '.') ?? 0);

/** For a laptop or papers only a bag with a known size counts: «напевно вміститься» is not an answer. */
export function fitsIn(product: Product, need: FitNeed): boolean {
  if (Math.floor(need.inches ?? Infinity) <= promisedInches(product)) return true;
  const sides = readSides(product);
  if (sides === null) return need.isRoomy === true && looksRoomy(product);
  return sides[0] >= need.long && sides[1] >= need.short;
}

/** A line of the model's card, so that Alina answers «чи вміститься ноутбук?» by the measures and not by the look. */
export function describeCapacity(product: Product): string {
  if (promisedInches(product) > 0) return `Вміщає: ноутбук до ${promisedInches(product)} дюймів і документи А4.`;
  if (readSides(product) === null) return '';
  const largest = [...LAPTOPS].reverse().find((laptop) => fitsIn(product, { long: laptop.long, short: laptop.short }));
  if (largest) return `Вміщає (пораховано за розміром): ноутбук до ${largest.upTo === 16.4 ? '15,6' : Math.floor(largest.upTo)} дюймів і документи А4.`;
  return fitsIn(product, PAPER_SIDES) ? 'Вміщає (пораховано за розміром): документи А4; ноутбук — НІ.' : 'Вміщає: ні ноутбук, ні документи А4 НЕ вмістяться — під них цю модель не пропонуй.';
}
