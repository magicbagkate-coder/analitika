import type { Product } from './shop-data.types';

import { isLeatherBag, isOfKind, readBagKind, wantsLeather } from './bag-kind';
import { isMarkedDown } from './markdown-price';
import { readMarkdownWish } from './markdown-wish';
import { fitsIn, readFitNeed } from './must-fit';
import { colourFamilies } from './offer-colour';
import { colourWord, photosOfColour } from './photo-menu';

export type SearchProductsParams = { products: Product[]; query: string; maxPrice?: number; inStockOnly?: boolean; mustFit?: boolean; limit?: number; /** Everything the client wrote: «під ноутбук» leaves out the bags it does not fit in. */ wish?: string };

const DEFAULT_LIMIT = 8;
const ARTICLE_HIT = 10;
const WORD_HIT = 1;
/** Less than a word: only decides between equals. */
const SHOWABLE_COLOUR = 0.5;
/** Three bags with flaws were all that a client looking for a brown one saw (owner's test, 2026-12-30). */
const ONLY_MARKED_DOWN = -0.75;
/** She asked for leather: textile with leather trim comes after any leather bag. */
const NOT_LEATHER = -3;

const compact = (text: string): string => text.toUpperCase().replace(/[^0-9A-ZА-ЯІЇЄҐ]/g, '');
const words = (text: string): string[] => text.toLowerCase().split(/[^0-9a-zа-яіїєґ'’,./]+/i).map((word) => word.replace(/^[,./]+|[,./]+$/g, '')).filter((word) => word.length >= 3);

/** Ukrainian word endings vary ("чорна", "чорний", "чорну"): a shared stem of 4+ letters is a hit. */
function stemOf(word: string): string {
  return word.length > 5 ? word.slice(0, word.length - 2) : word.slice(0, 4);
}

function scoreProduct(product: Product, query: string): number {
  // Sizes too: a reel screenshot often shows them ("16/9,5/23 см"), the surest way to the model when the name says little.
  const haystack = [product.key, product.title, product.size ?? '', product.sizeRecord ?? '', ...product.names, product.look ?? '', product.features ?? '', ...product.colours.map((colour) => colour.variant)].join(' ').toLowerCase();
  const articleHit = words(query).some((word) => /\d/.test(word) && compact(product.key).startsWith(compact(word))) ? ARTICLE_HIT : 0;
  const wordHits = words(query).filter((word) => haystack.includes(stemOf(word))).length * WORD_HIT;
  return articleHit + wordHits;
}

/** The bag is in stock in a colour she named and has a photo of it: white clutches without photos came first, and only beige ones were shown (2026-12-29). */
function hasShowableColour(product: Product, query: string): boolean {
  const wanted = colourFamilies(query);
  return product.colours.some((colour) => colour.available > 0 && wanted.some((family) => family.stock.test(colour.name ?? '')) && photosOfColour(product, colourWord(colour.variant)).length > 0);
}

const withoutMarkedDown = (product: Product): Product => ({ ...product, colours: product.colours.filter((colour) => !isMarkedDown(colour.variant)) });

/** Bags sold only with flaws in the colour she named go after the full-price ones, unless she asks for a discount. */
function markdownPenalty(product: Product, query: string): number {
  const wanted = colourFamilies(query);
  const named = product.colours.filter((colour) => wanted.some((family) => family.stock.test(colour.name ?? '')));
  const sold = named.length > 0 ? named : product.colours;
  return sold.length > 0 && sold.every((colour) => isMarkedDown(colour.variant)) ? ONLY_MARKED_DOWN : 0;
}

/**
 * Finds models for the agent by article or by words (kind, colour, material, brand). Out-of-stock models are left
 * out unless asked: the agent must never offer what is gone (owner, 2026-12-08).
 */
export function searchProducts(params: SearchProductsParams): Product[] {
  const inStockOnly = params.inStockOnly ?? true;
  // Her own latest word comes first: the agent went on searching «велика сумка» after «а менша є?» (rehearsal, 2026-12-30).
  const need = readFitNeed(params.wish ?? '') ?? readFitNeed(params.query);
  const markdown = readMarkdownWish(params.wish ?? '');
  const kind = readBagKind(params.wish ?? '') ?? readBagKind(params.query);
  const asksLeather = wantsLeather(params.wish ?? '');
  const products = markdown === 'none' ? params.products.map(withoutMarkedDown) : params.products;
  return products
    .filter((product) => !inStockOnly || product.colours.length > 0)
    // Without a 1С price the budget cannot be checked: such a model stays, and the agent asks about the price.
    .filter((product) => params.maxPrice === undefined || product.price === null || product.price <= params.maxPrice)
    .map((product) => ({ product, score: scoreProduct(product, params.query) }))
    .filter((item) => item.score > 0)
    .filter((item) => (item.score >= ARTICLE_HIT && !params.mustFit) || isOfKind(item.product, kind))
    // A model asked for by its article is shown whatever its size, unless it is about to be suggested.
    .filter((item) => need === null || (item.score >= ARTICLE_HIT && !params.mustFit) || fitsIn(item.product, need))
    .map((item) => (hasShowableColour(item.product, params.query) ? { ...item, score: item.score + SHOWABLE_COLOUR } : item))
    .map((item) => (markdown === 'any' || item.score >= ARTICLE_HIT ? item : { ...item, score: item.score + markdownPenalty(item.product, params.query) }))
    .map((item) => (asksLeather && !isLeatherBag(item.product) ? { ...item, score: item.score + NOT_LEATHER } : item))
    .sort((first, second) => second.score - first.score)
    .slice(0, params.limit ?? DEFAULT_LIMIT)
    .map((item) => item.product);
}
