import type { Product, ProductColour } from './shop-data.types';

import { isMarkedDown } from './markdown-price';
import { colourWord, photosOfColour, sameColour } from './photo-menu';

export type ColourFamily = { said: RegExp; stock: RegExp };

/** How a client-facing colour word relates to the colour words of 1С («т.капучино», «с.сірий»). */
const FAMILIES: ColourFamily[] = [
  { said: /ч[оеё]рн/i, stock: /чорн/i },
  { said: /шокол|коричн|кавов/i, stock: /шокол|корич|кав|капуч|руд|каштан/i },
  { said: /бордо|винн|червон|красн/i, stock: /бордо|винн|черв|марсал/i },
  { said: /(^|[^а-яіїєґ])сір|-сір|(^|[^а-яіїєґ])сер(ая|ую|ый|ые)/i, stock: /сір/i },
  { said: /беж|капучино|молочн|пудр|кремов|тауп|айвор|пісочн/i, stock: /беж|капуч|молоч|пудр|айвор|тауп|кремов|пісочн/i },
  { said: /зел[её]н|хакі|олив/i, stock: /зел|хакі|олив/i },
  { said: /(^|[^а-яіїєґ])син|-син|блакит/i, stock: /син|блакит|джинс|голуб/i },
  { said: /(^|[^а-яіїєґ])(біл|бел(ая|ую|ый|ые)|молочн|кремов|айвор)/i, stock: /біл|молоч|айвор|кремов/i },
];

/** The colours a text names, in its order: the first is the bag's own, later ones may be its hardware or straps. */
export function colourFamilies(text: string): ColourFamily[] {
  return FAMILIES.map((family) => ({ family, at: text.search(family.said) }))
    .filter((item) => item.at !== -1)
    .sort((first, second) => first.at - second.at)
    .map((item) => item.family);
}

/** The colours she named last: after «коричневі» her «а чорне що є?» is about black only (owner's test, 2026-12-30). `clientText` is newest first. */
export const latestColours = (clientText: string): ColourFamily[] => clientText.split(' / ').map(colourFamilies).find((families) => families.length > 0) ?? [];

/**
 * What a suggestion says of its own colour: the first colour word, with both halves of a double one. «Сіро-бежевий» about a bag that is
 * «бежевий» in 1С was taken for grey, and the bag was not sent (owner's test, 2026-12-29).
 */
export function ownColours(text: string): ColourFamily[] {
  const word = text.split(/\s+/).find((part) => colourFamilies(part).length > 0);
  return word ? colourFamilies(word) : [];
}

const isKnownColour = (name: string): boolean => FAMILIES.some((family) => family.stock.test(name));

/**
 * The in-stock colour a suggestion is about. The text, the photo and the stock must agree: «шоколадна сумочка» once came with
 * the photo of the grey one (2026-12-28). Undefined when no colour in stock fits, and the suggestion is not sent.
 */
export function findOfferColour(params: { product: Product; wanted: string; text: string }): ProductColour | undefined {
  const { product, wanted } = params;
  const families = ownColours(params.text);
  const isSaid = (name: string): boolean => families.some((family) => family.stock.test(name));
  const inStock = product.colours.filter((colour) => colour.available > 0);
  const agrees = (colour: ProductColour): boolean => families.length === 0 || !colour.name || !isKnownColour(colour.name) || isSaid(colour.name);
  const named = wanted.length > 0 ? inStock.filter((colour) => sameColour(colour.variant, wanted)) : inStock;
  const fitting = named.filter(agrees);
  const candidates = fitting.length > 0 ? fitting : inStock.filter((colour) => isSaid(colour.name ?? ''));
  const regular = candidates.filter((colour) => !isMarkedDown(colour.variant));
  // «Чорний шопер з уцінкою» is about the marked-down piece, not about the full-price one of the same colour.
  const flawed = isMarkedDown(wanted) || isMarkedDown(params.text) ? candidates.filter((colour) => isMarkedDown(colour.variant)) : [];
  const preferred = [flawed, regular, candidates].find((list) => list.length > 0) ?? [];
  return preferred.find((colour) => photosOfColour(product, colourWord(colour.variant)).length > 0) ?? preferred[0];
}
