import { findProductKey } from '../junior-manager/build-products';
import { isWebPhoto, webPhotoUrl, type PhotoIndexFile } from '../junior-manager/merge-photo-indexes';

export type PhotoTags = { [article: string]: { [photo: string]: { c: string; v: string; m?: string } } };
/** photo: a small picture for the table; photo_link: the full photo on Google Drive (or the shop site); colour: whether it shows the article's own colour («unknown» — the model's photos have no colour tags yet). */
export type PhotoColour = 'same' | 'other' | 'unknown';
export type ProductPhoto = { photo: string; photo_link: string; colour: PhotoColour };

/** Where the pictures are loaded from: allowed in the page's CSP and in the ChatGPT widget's. */
export const PHOTO_HOSTS = ['https://lh3.googleusercontent.com', 'https://www.magicbag.ua'];

/** Shots that show the whole bag come first; an unknown kind goes after them. */
const VIEW_ORDER = ['front', 'side', 'on_model', 'back', 'other', 'detail', 'open'];
const COLOUR_ORDER: PhotoColour[] = ['same', 'unknown', 'other'];
const viewRank = (view: string | undefined): number => (view && VIEW_ORDER.includes(view) ? VIEW_ORDER.indexOf(view) : VIEW_ORDER.length);
/** «9001-34» of «9001-34 GREY/BROWN» and of the site file «9001-34-grey-brown-katalog.jpg»: a Himawari colour has its own number, surer than the tag. */
const numberedVariant = (text: string): string | null => /^\d{3,5}-\d{2}(?!\d)/.exec(text)?.[0] ?? null;
const fileVariant = (id: string): string | null => (isWebPhoto(id) ? numberedVariant(id.slice(id.lastIndexOf('/') + 1)) : null);
/** 1С marks sale stock in the article: «9001-01 BLACK_АКЦІЯ» is the same bag. */
const withoutMark = (article: string): string => article.replace(/_(АКЦІЯ|УЦІНКА).*$/i, '');
const words = (text: string): string => ` ${text.toUpperCase().replace(/\s+/g, ' ').trim()}`;

const linksOf = (id: string): { photo: string; photo_link: string } =>
  isWebPhoto(id) ? { photo: webPhotoUrl(id), photo_link: webPhotoUrl(id) } : { photo: `https://lh3.googleusercontent.com/d/${id}=w200`, photo_link: `https://drive.google.com/file/d/${id}/view` };

function colourOf(params: { article: string; id: string; shot: string }): PhotoColour {
  const { article, id, shot } = params;
  const variant = fileVariant(id);
  if (variant && numberedVariant(article)) return variant === numberedVariant(article) ? 'same' : 'other';
  if (!shot || shot === 'any') return 'unknown';
  return words(article).endsWith(words(shot)) ? 'same' : 'other';
}

/**
 * The photo of a 1С article ("M1103-BL WINE") from the photo base: the same colour first, then the clearest shot. A model
 * without a colour ("M1103-BL") takes any colour. Null when the model has no photo of its own.
 */
export function pickProductPhoto(params: { article: string; model?: string; photos: PhotoIndexFile; tags: PhotoTags }): ProductPhoto | null {
  const { model, photos, tags } = params;
  const article = withoutMark(params.article);
  const key = findProductKey({ label: article, model, keys: Object.keys(photos) });
  if (!key) return null;
  const hasColour = words(article).trim().includes(' ') || numberedVariant(article) !== null;
  const ranked = photos[key]
    .map((photo) => ({ id: photo.id, shot: tags[key]?.[String(photo.n)]?.c ?? photo.c ?? '', tag: tags[key]?.[String(photo.n)] }))
    .filter((photo) => photo.tag?.m !== 'no')
    .map((photo) => ({ id: photo.id, colour: hasColour ? colourOf({ article, id: photo.id, shot: photo.shot }) : ('same' as const), named: fileVariant(photo.id) !== null, view: viewRank(photo.tag?.v) }))
    .sort((a, b) => COLOUR_ORDER.indexOf(a.colour) - COLOUR_ORDER.indexOf(b.colour) || Number(b.named) - Number(a.named) || a.view - b.view);
  return ranked.length ? { ...linksOf(ranked[0].id), colour: ranked[0].colour } : null;
}
