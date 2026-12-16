/** A photo index file: per model key, the photos with their stable number n and a Drive file id or a full https URL. */
export type PhotoIndexFile = { [article: string]: { n: number; id: string }[] };

/**
 * The photos of every model: the photoshoot beats the office «рабочая группа» photos (owner, 2026-12-11), and the shop
 * site's photos come last, as a fallback (owner, 2026-12-16: «сайт как запасной вариант», good for Himawari). Site
 * photos keep their own numbers (1001…), so the colour tags stay right when new photoshoot photos arrive.
 */
export function mergePhotoIndexes(params: { work: PhotoIndexFile; studio: PhotoIndexFile; site: PhotoIndexFile }): PhotoIndexFile {
  const own: PhotoIndexFile = { ...params.work, ...params.studio };
  const keys = [...new Set([...Object.keys(own), ...Object.keys(params.site)])];
  return Object.fromEntries(keys.map((key) => [key, [...(own[key] ?? []), ...(params.site[key] ?? [])]]));
}

/** Whether a photo id is a full web address (a site photo) rather than a Drive file id. */
export const isWebPhoto = (id: string): boolean => id.startsWith('https://');

/** A site address made safe to send: Cyrillic file names are percent-encoded once. */
export const webPhotoUrl = (id: string): string => (id.includes('%') ? id : encodeURI(id));
