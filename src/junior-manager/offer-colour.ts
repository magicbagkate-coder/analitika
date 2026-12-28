import type { Product, ProductColour } from './shop-data.types';

import { isMarkedDown } from './markdown-price';
import { colourWord, photosOfColour, sameColour } from './photo-menu';

type ColourFamily = { said: RegExp; stock: RegExp };

/** How a client-facing colour word relates to the colour words of 1С («т.капучино», «с.сірий»). */
const FAMILIES: ColourFamily[] = [
  { said: /чорн/i, stock: /чорн/i },
  { said: /шоколад|коричнев|кавов/i, stock: /шокол|корич|кав|капуч|руд|каштан/i },
  { said: /бордо|винн|червон/i, stock: /бордо|винн|черв|марсал/i },
  { said: /(^|[^а-яіїєґ])сір|-сір/i, stock: /сір/i },
  { said: /беж|капучино|молочн|пудр/i, stock: /беж|капуч|молоч|пудр|айвор|тауп/i },
  { said: /зелен|хакі|олив/i, stock: /зел|хакі|олив/i },
  { said: /(^|[^а-яіїєґ])син|-син|блакит/i, stock: /син|блакит|джинс|голуб/i },
  { said: /(^|[^а-яіїєґ])біл/i, stock: /біл|молоч|айвор/i },
];

/** The colour named first is the bag's own; later ones may be its hardware or straps. */
function findFamily(text: string): ColourFamily | null {
  const found = FAMILIES.map((family) => ({ family, at: text.search(family.said) })).filter((item) => item.at !== -1);
  if (found.length === 0) return null;
  return found.reduce((first, item) => (item.at < first.at ? item : first)).family;
}

const isKnownColour = (name: string): boolean => FAMILIES.some((family) => family.stock.test(name));

/**
 * The in-stock colour a suggestion is about. The text, the photo and the stock must agree: «шоколадна сумочка» once came with
 * the photo of the grey one (2026-12-28). Undefined when no colour in stock fits, and the suggestion is not sent.
 */
export function findOfferColour(params: { product: Product; wanted: string; text: string }): ProductColour | undefined {
  const { product, wanted } = params;
  const family = findFamily(params.text);
  const inStock = product.colours.filter((colour) => colour.available > 0);
  const agrees = (colour: ProductColour): boolean => !family || !colour.name || !isKnownColour(colour.name) || family.stock.test(colour.name);
  const named = wanted.length > 0 ? inStock.filter((colour) => sameColour(colour.variant, wanted)) : inStock;
  const fitting = named.filter(agrees);
  const candidates = fitting.length > 0 ? fitting : inStock.filter((colour) => family && family.stock.test(colour.name ?? ''));
  const regular = candidates.filter((colour) => !isMarkedDown(colour.variant));
  const preferred = regular.length > 0 ? regular : candidates;
  return preferred.find((colour) => photosOfColour(product, colourWord(colour.variant)).length > 0) ?? preferred[0];
}
