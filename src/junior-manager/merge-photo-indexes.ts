/** A photo index file: per model key, the photos with their stable number n and a Drive file id or a full https URL. */
export type PhotoIndexFile = { [article: string]: { n: number; id: string; c?: string }[] };
/** photo_tags.json: per model and photo number, the colour the tagger saw. */
type TagFile = { [article: string]: { [n: string]: { c: string } } };

/** Office photos added to a photoshoot model are numbered from here, so their tags never clash with the photoshoot's. */
export const WORK_EXTRA_FROM = 500;
const compact = (text: string): string => text.toUpperCase().replace(/[^0-9A-ZА-ЯІЇЄҐ]/g, '');

/**
 * The photos of every model: the photoshoot beats the office «рабочая группа» photos (owner, 2026-12-11), and the shop
 * site's photos come last, as a fallback (owner, 2026-12-16: «сайт как запасной вариант», good for Himawari). Site
 * photos keep their own numbers (1001…), so the colour tags stay right when new photoshoot photos arrive. When a
 * photoshoot model has a new colour only the office shot, those office photos (colour in the file name) are added after
 * the photoshoot ones, numbered from 501 (owner, 2026-12-16: «в новом цвете — офисные, в цвете, который есть, — студийные»).
 */
export function mergePhotoIndexes(params: { work: PhotoIndexFile; studio: PhotoIndexFile; site: PhotoIndexFile; tags?: TagFile }): PhotoIndexFile {
  const own: PhotoIndexFile = { ...params.work, ...params.studio };
  Object.entries(params.studio).forEach(([key, photos]) => {
    const shot = new Set(photos.map((photo) => compact(params.tags?.[key]?.[String(photo.n)]?.c ?? '')).filter((colour) => colour && colour !== 'OTHER' && colour !== 'NONE'));
    const extra = (params.work[key] ?? []).filter((photo) => photo.c && photo.c !== 'any' && !shot.has(compact(photo.c)));
    if (extra.length > 0) own[key] = [...photos, ...extra.map((photo) => ({ ...photo, n: WORK_EXTRA_FROM + photo.n }))];
  });
  const keys = [...new Set([...Object.keys(own), ...Object.keys(params.site)])];
  return Object.fromEntries(keys.map((key) => [key, [...(own[key] ?? []), ...(params.site[key] ?? [])]]));
}

/** Whether a photo id is a full web address (a site photo) rather than a Drive file id. */
export const isWebPhoto = (id: string): boolean => id.startsWith('https://');

/** A site address made safe to send: Cyrillic file names are percent-encoded once. */
export const webPhotoUrl = (id: string): string => (id.includes('%') ? id : encodeURI(id));
