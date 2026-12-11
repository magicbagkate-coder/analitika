const LOOKALIKES: { [cyrillic: string]: string } = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X', І: 'I' };
const MIN_MODEL_LENGTH = 4;
const MAX_FILES_PER_MODEL = 4;

const compact = (text: string): string => text.toUpperCase().replace(/[АВЕКМНОРСТУХІ]/g, (letter) => LOOKALIKES[letter]).replace(/[^0-9A-Z]/g, '');

/**
 * The arrival photos (labelled warehouse shots from the arrivals group, file names start with the article) are never sent to a
 * client, but they let the strongest model recognise a model that has no catalogue photo (owner, 2026-12-11: 1037 of 1307 models
 * in stock had none, so every screenshot of them went to a manager). Returns, per model key, the files that belong to it.
 */
export function matchArrivalPhotos(params: { files: string[]; modelKeys: string[] }): { [modelKey: string]: string[] } {
  const prepared = params.files.map((file) => ({ file, key: compact(file.replace(/_p\d+\.[a-z]+$/i, '')) }));
  const result: { [modelKey: string]: string[] } = {};
  params.modelKeys.forEach((modelKey) => {
    const wanted = compact(modelKey);
    if (wanted.length < MIN_MODEL_LENGTH) return;
    const found = prepared.filter((item) => item.key.startsWith(wanted)).map((item) => item.file).slice(0, MAX_FILES_PER_MODEL);
    if (found.length > 0) result[modelKey] = found;
  });
  return result;
}
