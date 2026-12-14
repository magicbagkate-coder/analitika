import type { PhotoTag, Product } from './shop-data.types';

const PER_COLOUR = 3;
const INSIDE = 2;
/** The nicest shots first: the bag from the front, then worn, then from the side. */
const VIEW_ORDER = ['front', 'on_model', 'side'];

const compact = (text: string): string => text.toUpperCase().replace(/УЦІНКА|УЦЕНКА|АКЦІЯ|AKЦIЯ/g, '').replace(/[^0-9A-ZА-ЯІЇЄҐ]/g, '');

type Numbered = { number: number; tag: PhotoTag };

/** The colour word of a variant: "L6137-F D.APRICOT" of model "L6137-F" is "D.APRICOT". */
function colourOf(product: Product, variant: string): string {
  return variant.toUpperCase().startsWith(product.key.toUpperCase()) ? variant.slice(product.key.length).trim() : variant;
}

function photosOfColour(photos: Numbered[], colour: string): number[] {
  const wanted = compact(colour);
  return photos
    .filter((photo) => wanted.length > 0 && compact(photo.tag.colour) === wanted && VIEW_ORDER.includes(photo.tag.view))
    .sort((first, second) => VIEW_ORDER.indexOf(first.tag.view) - VIEW_ORDER.indexOf(second.tag.view))
    .slice(0, PER_COLOUR)
    .map((photo) => photo.number);
}

/**
 * Which photo numbers to send for each colour in stock, worked out from the photo tags (owner, 2026-12-11: picking photos by eye took
 * Alina 3-5 paid steps per answer and once sent a blue bag). Open-bag shots only when the strong model confirmed they are this model.
 */
export function formatPhotoMenu(product: Product): string {
  if (product.photoIds.length === 0) return 'Фото для клієнтки: жодного (якщо просить фото — "Надішлю Вам фото 🌸" і handoff=manager).';
  const photos: Numbered[] = (product.photoTags ?? []).flatMap((tag, index) => (tag ? [{ number: index + 1, tag }] : []));
  if (photos.length === 0) return `Фото для клієнтки: ${product.photoIds.length} шт, ще не розмічені — переглянь view_photos перед вибором.`;
  const byColour = product.colours.map((colour) => {
    const word = colourOf(product, colour.variant);
    const numbers = photosOfColour(photos, word);
    return `${word} — ${numbers.length > 0 ? numbers.join(', ') : 'без фото (опиши словами; фото надішле менеджер)'}`;
  });
  const inside = photos.filter((photo) => photo.tag.view === 'open' && photo.tag.sameModel === 'yes').slice(0, INSIDE).map((photo) => `${photo.number} (${photo.tag.colour === 'OTHER' ? 'на фото ІНШИЙ колір, не з наявності: кажи «всередині вона така сама, на фото інший колір»' : photo.tag.colour})`);
  const insideLine = inside.length > 0 ? `; всередині (однакова в усіх кольорах) — ${inside.join(', ')}` : '';
  return `Фото для клієнтки (номери для photoNumbers, view_photos не потрібен): ${byColour.join('; ')}${insideLine}.`;
}
