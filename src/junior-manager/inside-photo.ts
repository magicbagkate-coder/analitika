import type { Product } from './shop-data.types';

import { sameColour } from './photo-menu';
import { photoMark } from './plan-offers';

export type InsidePhoto = { number: number; isOtherColour: boolean };

/** The open bag to show next to its size, of the colour she is looking at when there is one; null when there is none or she has seen it. */
export function pickInsidePhoto(params: { product: Product; isSent: (photo: string) => boolean }): InsidePhoto | null {
  const { product, isSent } = params;
  const photos = product.photoIds.flatMap((_, index) => {
    const tag = product.photoTags?.[index];
    return tag ? [{ number: index + 1, tag, seen: isSent(photoMark(product, index + 1)) }] : [];
  });
  const open = photos.filter((photo) => photo.tag.view === 'open' && photo.tag.sameModel === 'yes');
  if (open.length === 0 || open.some((photo) => photo.seen)) return null;
  const shown = photos.filter((photo) => photo.seen).map((photo) => photo.tag.colour);
  const colours = shown.length > 0 ? shown : product.colours.map((colour) => colour.variant);
  const isKnown = (colour: string): boolean => colours.some((known) => sameColour(known, colour));
  const best = open.find((photo) => isKnown(photo.tag.colour)) ?? open[0];
  return { number: best.number, isOtherColour: !isKnown(best.tag.colour) };
}

/** She named the colour of the photo she meant, and the code sent another one: «на фото шоколадний» stood over a red bag (rehearsal, 2026-12-29). */
export function neutralPhotoColour(params: { text: string; meant: string[]; sent: string[] }): string {
  const { text, meant, sent } = params;
  if (meant.length === 0 || sent.length === 0 || sent.some((url) => meant.includes(url))) return text;
  return text.replace(/(на фото) (?!інш)(?:вона |він )?[а-яіїєґ'’-]+(?=\s*(?:[,.!—–]|$|\p{Extended_Pictographic}))/iu, '$1 інший колір');
}
