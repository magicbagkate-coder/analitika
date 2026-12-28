const LOOKALIKES: { [cyrillic: string]: string } = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X', І: 'I' };
const MIN_MODEL_LENGTH = 4;
const MAX_FILES_PER_MODEL = 4;
/** «BL», «E», «1P» right after the article name another bag: M1005-BS is not M1005. A colour word or a colour number is not a suffix. */
const ARTICLE_SUFFIX = /^([A-Z]{1,2}|\d+[A-Z]{1,2})$/;

const compact = (text: string): string => text.toUpperCase().replace(/[АВЕКМНОРСТУХІ]/g, (letter) => LOOKALIKES[letter]).replace(/[^0-9A-Z]/g, '');

/** The longest known model the file name starts with, whole pieces only: «Y9091-black» once went to Y9091-BL. */
function modelOf(file: string, known: Set<string>): string | null {
  const pieces = file.replace(/_p\d+\.[a-z]+$/i, '').split(/[\s\-_]+/).map(compact);
  for (let count = pieces.length; count > 0; count -= 1) {
    const article = pieces.slice(0, count).join('');
    if (known.has(article)) return ARTICLE_SUFFIX.test(pieces[count] ?? '') ? null : article;
  }
  return null;
}

/**
 * The arrival photos (labelled warehouse shots from the arrivals group, file names start with the article) are never sent to a
 * client, but they let the strongest model recognise a model that has no catalogue photo (owner, 2026-12-11: 1037 of 1307 models
 * in stock had none, so every screenshot of them went to a manager). Returns, per model key, the files that belong to it.
 */
export function matchArrivalPhotos(params: { files: string[]; modelKeys: string[] }): { [modelKey: string]: string[] } {
  const keyOf = new Map(params.modelKeys.map((modelKey) => [compact(modelKey), modelKey] as const).filter(([article]) => article.length >= MIN_MODEL_LENGTH));
  const known = new Set(keyOf.keys());
  const result: { [modelKey: string]: string[] } = {};
  params.files.forEach((file) => {
    const modelKey = keyOf.get(modelOf(file, known) ?? '');
    if (!modelKey) return;
    const files = result[modelKey] ?? [];
    if (files.length < MAX_FILES_PER_MODEL) result[modelKey] = [...files, file];
  });
  return result;
}
