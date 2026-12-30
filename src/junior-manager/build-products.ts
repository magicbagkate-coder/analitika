import type { PhotoTag, Product, ProductColour, StockItem } from './shop-data.types';

import { isMarkedDown } from './markdown-price';
import { describeDimensions } from './size-words';

/** `c`: the colour from the file name, only office photos have it. */
type PhotoRef = { n: number; id: string; c?: string };
type PhotoIndex = { [key: string]: PhotoRef[] };
type SizeRecord = { article: string; size: string | null; handle: string | null; strap: string | null };
type SaleItem = { variant: string; salePrice: number };
type ReservedLine = { variant: string; quantity: number };
type CatalogPrices = { [key: string]: { price?: number } };
type InvoicePrices = { [model: string]: number };

/**
 * catalogPrices / invoicePrices: the CRM catalogue and the latest arrival invoice — a stand-in until 1С gives prices. A price is
 * used only when both agree (owner, 2026-12-10): a disagreement means one of them is stale, so Alina asks instead.
 */
export type BuildProductsParams = {
  stock: StockItem[];
  reserved: ReservedLine[];
  photos: PhotoIndex;
  sizes: SizeRecord[];
  sale: SaleItem[];
  catalogPrices: CatalogPrices;
  invoicePrices: InvoicePrices;
  /** Retail price per variant from 1С. When given, it is the only price source (owner, 2026-12-11) and the two stand-ins are ignored. */
  onecPrices?: { [variant: string]: number };
  /** The full 1С price per variant, before any promo: told to the client next to a marked-down price. */
  regularPrices?: { [variant: string]: number };
  /** photo_tags.json: per model and photo number, the colour and the view of each catalogue photo. */
  photoTags?: { [article: string]: { [number: string]: { c: string; v: string; m?: string } } };
  /** photo_straps.json: by photo id, how surely the bag hangs on the shoulder in it. */
  strapScores?: { [photoId: string]: number };
};

/**
 * The sizes group wrote articles with Cyrillic letters that look Latin ("М1113-1Р" with a Cyrillic М and Р, 2026-12-11: 235 of 808
 * records), so the size of M1113-1P was never found. Both sides are read with the lookalikes turned into Latin letters.
 */
const LOOKALIKES: { [cyrillic: string]: string } = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X', І: 'I' };
const toLatin = (text: string): string => text.toUpperCase().replace(/[АВЕКМНОРСТУХІ]/g, (letter) => LOOKALIKES[letter]);

const compactForms = new Map<string, string>();
const spacedForms = new Map<string, string>();

/** Every label is compared with every key, millions of times: cleaning the text anew each time froze the whole service for 8 s (2026-12-28). */
function remembered(params: { forms: Map<string, string>; text: string; clean: (text: string) => string }): string {
  const known = params.forms.get(params.text);
  if (known !== undefined) return known;
  const cleaned = params.clean(params.text);
  params.forms.set(params.text, cleaned);
  return cleaned;
}

const compact = (text: string): string => remembered({ forms: compactForms, text, clean: (raw) => toLatin(raw).replace(/[^0-9A-ZА-ЯІЇЄҐ]/g, '') });
const spaced = (text: string): string => remembered({ forms: spacedForms, text, clean: (raw) => toLatin(raw).replace(/[^0-9A-ZА-ЯІЇЄҐ]+/g, ' ').trim() });

/** The price before a markdown or a discount from the owner's sheet; undefined for a bag sold at its usual price. */
function fullPriceOf(params: { variant: string; price?: number; regular?: number }): number | undefined {
  if (isMarkedDown(params.variant)) return params.regular;
  return params.price !== undefined && params.regular !== undefined && params.regular > params.price ? params.regular : undefined;
}

/** Whether the first `length` characters (spaces aside) end inside a word: "18297 C|OFFEE", but not "C1035 F| BLACK". */
function cutsWord(label: string, length: number): boolean {
  const rest = label.replace(new RegExp(`^(?:\\S\\s*?){${length}}`), '');
  const last = label.charAt(label.length - rest.length - 1);
  return /[A-Z]/.test(last) && /^[A-Z]{2}/.test(rest);
}

/**
 * The longest key a stock variant (or a size article) starts with. "1245-05" must not fall under "124": a key ending in
 * a digit may not be followed by another digit, unless the whole model equals the key.
 */
export function findProductKey(params: { label: string; model?: string; keys: string[] }): string | null {
  const label = compact(params.label);
  const model = params.model ? compact(params.model) : '';
  const fits = (key: string): boolean => {
    const short = compact(key);
    if (short.length === 0) return false;
    if (short === model || short === label) return true;
    if (!label.startsWith(short)) return false;
    // Photo folders called «M» and «YX» once gathered dozens of unrelated bags as one model (2026-12-28).
    if (!/[0-9]/.test(short)) return false;
    // "1881-15" belongs to "1881": the key ends right where the label has a separator.
    if (spaced(params.label).startsWith(`${spaced(key)} `)) return true;
    // «18297 COFFEE» is not the suede "18297-C": the chocolate backpack was left without its photos (2026-12-30).
    if (/[0-9]/.test(short) && cutsWord(spaced(params.label), short.length)) return false;
    const splitsNumber = /[0-9]/.test(short.charAt(short.length - 1)) && /[0-9]/.test(label.charAt(short.length));
    return !splitsNumber;
  };
  const found = params.keys.filter(fits);
  if (found.length === 0) return null;
  return found.reduce((best, key) => (compact(key).length > compact(best).length ? key : best));
}

/**
 * Y9091-BL is another bag than Y9091: its own leather, price and size. Kept under the photos of Y9091 it lost its size and arrival photo, and
 * a screenshot with «18/10/26 см» on it was not recognised (owner's test, 2026-12-28). Only while both are in stock: a lone Y9761P is the bag of the Y9761 photos.
 */
function isSeparateArticle(params: { model: string; key: string; stockModels: Set<string> }): boolean {
  const base = compact(params.key);
  return params.stockModels.has(base) && /^[A-Z]{1,3}$/.test(compact(params.model).slice(base.length));
}

/** The tag of one catalogue photo, or null while it is not tagged. */
function tagOf(params: { tags: BuildProductsParams['photoTags']; straps: BuildProductsParams['strapScores']; article: string; photo: PhotoRef }): PhotoTag | null {
  const tag = params.tags?.[params.article]?.[String(params.photo.n)];
  if (!tag) return null;
  const seen: PhotoTag = { colour: tag.c, view: tag.v, sameModel: tag.m, strapScore: params.straps?.[params.photo.id] };
  return params.photo.c === undefined ? seen : { ...seen, office: true };
}

/** A size written for "G07" belongs to the models G07.355, G07.285 ...: the record's article followed by a dot, a dash or a space. */
function familyOf(params: { article: string; products: Map<string, Product> }): Product[] {
  const start = spaced(params.article);
  if (start.length < 3) return [];
  return [...params.products.values()].filter((product) => spaced(product.key).startsWith(`${start} `));
}

function describeSize(record: SizeRecord): string {
  return [record.size ? describeDimensions(record.size) : null, record.handle, record.strap].filter((part): part is string => Boolean(part)).join(', ');
}

/**
 * Joins stock (minus the open orders), photos, sizes and the -50% list into one product per model. Models out of stock
 * keep their photos. Prices are to come from 1С; until it is connected the CRM catalogue price stands in.
 */
export function buildProducts(params: BuildProductsParams): Product[] {
  // Yesterday's names must not pile up in memory.
  compactForms.clear();
  spacedForms.clear();
  const photoKeys = Object.keys(params.photos);
  const salePrices = new Map(params.sale.map((item) => [compact(item.variant), item.salePrice]));
  const reserved = new Map<string, number>();
  const stockVariants = params.stock.map((item) => compact(item.variant));
  params.reserved.forEach((line) => {
    // An order may name the variant without the 1С suffix ("9001-01 BLACK" for "9001-01 BLACK АКЦІЯ").
    const exact = compact(line.variant);
    const target = stockVariants.includes(exact) ? exact : (stockVariants.find((variant) => variant.startsWith(exact)) ?? exact);
    reserved.set(target, (reserved.get(target) ?? 0) + line.quantity);
  });
  const products = new Map<string, Product>();
  const ensure = (key: string): Product => {
    const existing = products.get(key);
    if (existing) return existing;
    const catalogPrice = params.catalogPrices[key]?.price;
    const agreed = !params.onecPrices && catalogPrice !== undefined && params.invoicePrices[key] === catalogPrice ? catalogPrice : null;
    const created: Product = { key, title: '', names: [], price: agreed, size: null, colours: [], photoIds: (params.photos[key] ?? []).map((photo) => photo.id), photoTags: (params.photos[key] ?? []).map((photo) => tagOf({ tags: params.photoTags, straps: params.strapScores, article: key, photo })) };
    products.set(key, created);
    return created;
  };

  photoKeys.forEach(ensure);
  const stockModels = new Set(params.stock.map((item) => compact(item.model)));
  for (const item of params.stock) {
    const available = item.available - (reserved.get(compact(item.variant)) ?? 0);
    if (available <= 0) continue;
    const photoKey = findProductKey({ label: item.variant, model: item.model, keys: photoKeys });
    const product = ensure(photoKey && !isSeparateArticle({ model: item.model, key: photoKey, stockModels }) ? photoKey : item.model);
    const colour: ProductColour = { variant: item.variant, available, salePrice: salePrices.get(compact(item.variant)), price: params.onecPrices?.[item.variant], name: item.name, fullPrice: fullPriceOf({ variant: item.variant, price: params.onecPrices?.[item.variant], regular: params.regularPrices?.[item.variant] }) };
    product.colours.push(colour);
    product.price ??= colour.price ?? null;
    if (!product.names.includes(item.name)) product.names.push(item.name);
  }
  for (const record of params.sizes) {
    const key = findProductKey({ label: record.article, keys: [...products.keys()] });
    const matching = key ? [products.get(key)] : familyOf({ article: record.article, products });
    matching.forEach((product) => {
      if (!product || product.size !== null) return;
      product.size = describeSize(record) || null;
      product.sizeRecord = record.size ?? undefined;
    });
  }
  return [...products.values()];
}
