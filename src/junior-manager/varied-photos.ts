import type { PhotoTag, Product } from './shop-data.types';

import { photoMark } from './plan-offers';
import { sameColour } from './photo-menu';

type IsSent = (photo: string) => boolean;
type Tagged = { number: number; tag: PhotoTag };

/** One shot of each kind, in this order (owner, 2026-12-28): worn, one side, the other side, open. The first view that exists is taken. */
const KINDS = [['on_model'], ['front', 'side'], ['back', 'side'], ['open']];
const INSIDE_VIEWS = ['open', 'detail'];
const MAX_COLOURS = 4;

const taggedPhotos = (product: Product): Tagged[] => product.photoIds.flatMap((_, index) => {
  const tag = product.photoTags?.[index];
  return tag ? [{ number: index + 1, tag }] : [];
});

const isInside = (tag: PhotoTag): boolean => INSIDE_VIEWS.includes(tag.view);

/** An open-bag shot must be confirmed as this model; of another colour it will do, the inside is the same. */
function fits(params: { tag: PhotoTag; view: string; colour: string }): boolean {
  if (params.tag.view !== params.view) return false;
  if (params.view === 'open') return params.tag.sameModel === 'yes';
  return sameColour(params.tag.colour, params.colour);
}

/** Different shots of one colour, never two of the same kind; a kind she has already seen is skipped while there is a new one. */
export function pickVariedPhotos(params: { product: Product; colour: string; isSent: IsSent }): number[] {
  const { product, colour, isSent } = params;
  const photos = taggedPhotos(product);
  const seen = (photo: Tagged): boolean => isSent(photoMark(product, photo.number));
  const ofView = (view: string): Tagged[] => {
    const found = photos.filter((photo) => fits({ tag: photo.tag, view, colour }));
    return view === 'open' ? [...found.filter((photo) => sameColour(photo.tag.colour, colour)), ...found.filter((photo) => !sameColour(photo.tag.colour, colour))] : found;
  };
  const usedViews = new Set<string>();
  const picked = KINDS.flatMap((views): number[] => {
    const view = views.find((name) => !usedViews.has(name) && ofView(name).length > 0);
    if (!view) return [];
    usedViews.add(view);
    if (ofView(view).some(seen)) return [];
    return [ofView(view)[0].number];
  });
  if (picked.length > 0) return picked;
  const next = KINDS.flat().flatMap(ofView).find((photo) => !seen(photo));
  return next ? [next.number] : [];
}

/** What to send for the numbers Alina named: she once sent three front shots of one bag (owner, 2026-12-28: «нахера мне 3 одинаковые фотографии»). */
export function varyPhotos(params: { product: Product; numbers: number[]; wantsMore: boolean; isSent: IsSent }): number[] {
  const { product, numbers, wantsMore, isSent } = params;
  const named = taggedPhotos(product).filter((photo) => numbers.includes(photo.number));
  if (named.length < numbers.length) return numbers;
  const outside = named.filter((photo) => !isInside(photo.tag));
  if (outside.length === 0) return named.filter((photo, index) => named.findIndex((other) => other.tag.view === photo.tag.view) === index).map((photo) => photo.number);
  const byColour = outside.filter((photo, index) => outside.findIndex((other) => sameColour(other.tag.colour, photo.tag.colour)) === index);
  if (byColour.length > 1) return byColour.slice(0, MAX_COLOURS).map((photo) => photo.number);
  if (numbers.length === 1 && !wantsMore) return numbers;
  return pickVariedPhotos({ product, colour: byColour[0].tag.colour, isSent });
}
