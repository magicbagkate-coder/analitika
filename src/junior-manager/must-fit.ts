import type { FitNeed } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';

type LaptopSide = FitNeed & { upTo: number };

const LAPTOP = /ноут|лептоп|макбук|mac\s?book|laptop/i;
const PAPERS = /[аa]\s?4(?!\d)|документ/i;
const SMALL = /клатч|маленьк|невелик|невеличк|небольш/i;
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

export const wantsLaptop = (text: string): boolean => LAPTOP.test(text);

export function readInches(text: string): number | null {
  const found = INCHES.exec(text)?.[1] ?? (wantsLaptop(text) ? BARE_INCHES.exec(text)?.[1] : undefined);
  return found ? Number(found.replace(',', '.')) : null;
}

/** What has to fit in, from everything she wrote (the newest message first): under «під ноутбук» a small barrel bag went out (owner's test, 2026-12-29). */
export function readFitNeed(clientText: string): FitNeed | null {
  const newest = clientText.split(' / ')[0];
  if (SMALL.test(newest) && !LAPTOP.test(newest) && !PAPERS.test(newest)) return null;
  if (LAPTOP.test(clientText)) {
    const inches = readInches(clientText) ?? USUAL_INCHES;
    const sides = LAPTOPS.find((laptop) => inches <= laptop.upTo) ?? LAPTOPS[LAPTOPS.length - 1];
    return { long: sides.long, short: sides.short, inches };
  }
  return PAPERS.test(clientText) ? PAPER_SIDES : null;
}

function readSides(product: Product): number[] | null {
  const sides = ['ширина', 'висота'].map((name) => Number(new RegExp(`${name} (\\d+(?:[.,]\\d+)?)`).exec(product.size ?? '')?.[1]?.replace(',', '.')));
  return sides.some(Number.isNaN) ? null : sides.sort((first, second) => second - first);
}

/** «Ноутбук до 15″» on the shop site beats the outside measures: the pocket is made for it. */
const promisedInches = (product: Product): number => Number(/ноутбук\S*\s+до\s+(\d+(?:[.,]\d)?)/i.exec(product.features ?? '')?.[1]?.replace(',', '.') ?? 0);

/** Only a bag with a known size counts: «напевно вміститься» is not an answer. */
export function fitsIn(product: Product, need: FitNeed): boolean {
  if (Math.floor(need.inches ?? Infinity) <= promisedInches(product)) return true;
  const sides = readSides(product);
  return sides !== null && sides[0] >= need.long && sides[1] >= need.short;
}

/** A line of the model's card, so that Alina answers «чи вміститься ноутбук?» by the measures and not by the look. */
export function describeCapacity(product: Product): string {
  if (promisedInches(product) > 0) return `Вміщає: ноутбук до ${promisedInches(product)} дюймів і документи А4.`;
  if (readSides(product) === null) return '';
  const largest = [...LAPTOPS].reverse().find((laptop) => fitsIn(product, { long: laptop.long, short: laptop.short }));
  if (largest) return `Вміщає (пораховано за розміром): ноутбук до ${largest.upTo === 16.4 ? '15,6' : Math.floor(largest.upTo)} дюймів і документи А4.`;
  return fitsIn(product, PAPER_SIDES) ? 'Вміщає (пораховано за розміром): документи А4; ноутбук — НІ.' : 'Вміщає: ні ноутбук, ні документи А4 НЕ вмістяться — під них цю модель не пропонуй.';
}
