import type { PhotoTag, Product } from './shop-data.types';

const PER_COLOUR = 3;
const INSIDE = 2;
/** The nicest shots first: the bag from the front, then worn, then from the side. */
const VIEW_ORDER = ['front', 'on_model', 'side'];

/** Tags for «a colour we do not have» and «no bag»: a 1С variant may be called OTHER too (9116, 2026-12-28). */
const NOT_A_COLOUR = ['OTHER', 'NONE'];

const compact = (text: string): string => text.toUpperCase().replace(/УЦІНКА|УЦЕНКА|АКЦІЯ|AKЦIЯ/g, '').replace(/[^0-9A-ZА-ЯІЇЄҐ]/g, '');

type Numbered = { number: number; tag: PhotoTag };

/**
 * The colour word of a variant or a colour the agent asks for: "L6137-F D.APRICOT" → "D.APRICOT", "9001-01 BLACK_АКЦІЯ" → "BLACK_АКЦІЯ"
 * (the «АКЦІЯ» mark is dropped when comparing; 2026-12-16: a photo key like 9001 holds the models 9001-01, 9001-03 …, so cutting the key off left "-01 BLACK" and no photo matched).
 */
export function colourWord(text: string): string {
  const words = text.trim().split(/\s+/);
  const colour = words.length > 1 && /\d/.test(words[0]) ? words.slice(1).join(' ') : text.trim();
  return colour;
}

/** Whether two colour names mean the same colour, whatever model prefix or «АКЦІЯ» mark they carry. */
export function sameColour(first: string, second: string): boolean {
  const wanted = compact(colourWord(first));
  return wanted.length > 0 && wanted === compact(colourWord(second));
}

const numberedPhotos = (product: Product): Numbered[] => (product.photoTags ?? []).flatMap((tag, index) => (tag && product.photoIds[index] ? [{ number: index + 1, tag }] : []));

/** The numbers of the model's photos of one colour, the nicest first. */
export function photosOfColour(product: Product, colour: string): number[] {
  return numberedPhotos(product)
    .filter((photo) => !NOT_A_COLOUR.includes(photo.tag.colour) && sameColour(photo.tag.colour, colour) && VIEW_ORDER.includes(photo.tag.view))
    .sort((first, second) => VIEW_ORDER.indexOf(first.tag.view) - VIEW_ORDER.indexOf(second.tag.view))
    .map((photo) => photo.number);
}

/**
 * Which photo numbers to send for each colour in stock, worked out from the photo tags (owner, 2026-12-11: picking photos by eye took
 * Alina 3-5 paid steps per answer and once sent a blue bag). Open-bag shots only when the strong model confirmed they are this model.
 */
export function formatPhotoMenu(product: Product): string {
  if (product.photoIds.length === 0) return 'Фото для клієнтки: жодного (якщо просить фото — "Надішлю Вам фото 🌸" і handoff=manager).';
  const photos = numberedPhotos(product);
  if (photos.length === 0) return `Фото для клієнтки: ${product.photoIds.length} шт, ще не розмічені — переглянь view_photos перед вибором.`;
  const byColour = product.colours.map((colour) => {
    const word = colourWord(colour.variant);
    const numbers = photosOfColour(product, word).slice(0, PER_COLOUR);
    return `${word} — ${numbers.length > 0 ? numbers.join(', ') : 'без фото (опиши словами; фото надішле менеджер)'}`;
  });
  const inside = photos.filter((photo) => photo.tag.view === 'open' && photo.tag.sameModel === 'yes').slice(0, INSIDE).map((photo) => `${photo.number} (${photo.tag.colour === 'OTHER' ? 'на фото ІНШИЙ колір, не з наявності: кажи «всередині вона така сама, на фото інший колір»' : photo.tag.colour})`);
  const insideLine = inside.length > 0 ? `; всередині (однакова в усіх кольорах) — ${inside.join(', ')}` : '';
  return `Фото для клієнтки (номери для photoNumbers, view_photos не потрібен): ${byColour.join('; ')}${insideLine}.`;
}
