import { normalizeArticle } from './normalize-article';
import { parseFileArticles } from './parse-file-articles';
import { switchKeyboardLayout } from './switch-keyboard-layout';

type FileArticles = { fileName: string; articles: string[] };

// O typed for 0 and I for 1 are the usual slips; applied to BOTH sides so a real "O" in an article still matches itself.
function readLettersAsDigits(article: string): string {
  return article.replace(/O/g, '0').replace(/I/g, '1');
}

function keepAsIs(article: string): string {
  return article;
}

function filesWithArticle(params: { files: FileArticles[]; article: string; shape: (article: string) => string }): string[] {
  if (params.article.length === 0) return [];
  return params.files.filter((file) => file.articles.some((candidate) => params.shape(candidate) === params.shape(params.article))).map((file) => file.fileName);
}

/**
 * Files whose name carries the article written in a chat note; whole-article match only, never a part of one.
 * The note is read as written first (Cyrillic twins of Latin letters already count as the same letter);
 * only when nothing is found, as if typed with the wrong keyboard layout, and then with O/I read as 0/1.
 * The first reading that finds files wins, so a loose guess never overrides an exact one. Last of all, a colour
 * article ("124-03") falls back to its model's video ("124").
 */
export function findMatchingFiles(noteText: string, fileNames: string[]): string[] {
  const files = fileNames.map((fileName) => ({ fileName, articles: parseFileArticles(fileName) }));
  const asWritten = normalizeArticle(noteText);
  const readings = [
    { article: asWritten, shape: keepAsIs },
    { article: normalizeArticle(switchKeyboardLayout(noteText)), shape: keepAsIs },
    { article: asWritten, shape: readLettersAsDigits },
  ];

  for (const reading of readings) {
    const found = filesWithArticle({ files, ...reading });
    if (found.length > 0) return found;
  }
  return filesWithArticle({ files, article: modelOfColour(noteText), shape: keepAsIs });
}

// "124-03", "9001-01": one backpack model in a colour, and the folder has one video per model (owner, 2026-12-03).
// Only a 1-2 digit tail after a dash or dot — "0320.281" or "G07.355" are whole articles of their own.
const COLOUR_TAIL = /^(.*\d)\s*[-.]\s*\d{1,2}\s*$/;

/** The model of a colour article ("124-03" → "124"), or empty when the article has no such tail. */
function modelOfColour(noteText: string): string {
  const match = COLOUR_TAIL.exec(noteText.trim());
  return match ? normalizeArticle(match[1]) : '';
}
