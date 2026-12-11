const MISSING_PHRASE = /(немає|нема)\s+(зараз\s+)?(під рукою|в наявності|у наявності)|на жаль/i;
const REPLACEMENT = 'Надішлю Вам фото цього кольору окремо 🌸';

/**
 * The shop never tells a client that something is missing (owner, 2026-12-11), yet the model still wrote «Фото саме цього кольору
 * зараз немає під рукою». Such a sentence is swapped for a promise to send the photo; the rest of the text stays.
 */
export function softenMissingPhrases(text: string): string {
  const sentences = text.split(/(?<=[.!?…\p{Extended_Pictographic}])\s+/u);
  const softened = sentences.map((sentence) => (MISSING_PHRASE.test(sentence) ? REPLACEMENT : sentence));
  return softened.filter((sentence, index) => sentence !== REPLACEMENT || softened.indexOf(sentence) === index).join(' ');
}
