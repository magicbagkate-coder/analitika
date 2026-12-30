import type { JuniorReply } from '../claude/junior-reply-shared';

const NUMBER = '(\\d{1,2}(?:[.,]\\d{1,2})?)';
/** The staff write «height/depth/width»: «13/1/22 см». */
const TRIPLE = new RegExp(`(?<![\\d/])(розмір\\s*[:—–-]?\\s*)?${NUMBER}\\s*/\\s*${NUMBER}\\s*/\\s*${NUMBER}(?![\\d/])(\\s*см)?`, 'giu');
/** «27×31 см» is copied from the card, where the width comes first (rehearsal, 2026-12-30). */
const PAIR = new RegExp(`(?<![\\d×xх*]\\s*)${NUMBER}\\s*[×xх*]\\s*${NUMBER}\\s*см(?![а-яіїєґ])`, 'giu');
/** «22 см по низу, 26 см верх»: the note is about the width, so the width stays last. */
const WIDTH_NOTE = /^\s*(по|низ|верх|внизу|пр|в найшир|з карм)/i;
/** A soft bag is measured empty: 1-2 cm is not its real depth. */
const FLAT_DEPTH = 2;
const FLAT_IN_TEXT = /,?\s*(?:глибина|товщина)\s*[—:-]?\s*[012](?:[.,]\d+)?\s*см/giu;
const FLAT_WORD = /пласк|плоск/i;
const REAL_DEPTH = /глибина\s*(?:[3-9]|\d{2})/i;
const CALLED_FLAT = /(?<=[А-ЯІЇЄҐа-яіїєґ]) (?:пласк|плоск)(?:ий|а|е)(?=[\s:,.])/giu;
const FLAT_NOTE = 'глибину цифрою НЕ називай: міряли порожньою, без речей вона пласка, це й скажи';

type WordParams = { text: string; flatNote: string };

const toNumber = (text: string): number => Number(text.replace(',', '.'));

function replaceTriples(params: WordParams): string {
  const { text, flatNote } = params;
  return text.replace(TRIPLE, (...match: string[]) => {
    const [whole, label, height, depth, width] = match;
    const start = Number(match[6]);
    // «42/37/18» of a travel bag was written in another order: which number is the depth is not guessed.
    if (toNumber(depth) > Math.min(toNumber(height), toNumber(width))) return whole;
    const isFlat = toNumber(depth) <= FLAT_DEPTH;
    const depthText = isFlat ? flatNote : `глибина ${depth} см`;
    const heightText = `висота ${height} см`;
    const widthText = `ширина ${width} см`;
    const hasWidthNote = WIDTH_NOTE.test(text.slice(start + whole.length));
    const ordered = hasWidthNote ? [heightText, depthText, widthText] : [widthText, heightText, depthText];
    const words = ordered.filter((part) => part.length > 0).join(', ');
    return label && /^Р/.test(label) ? words.charAt(0).toUpperCase() + words.slice(1) : words;
  });
}

/** «13/1/22 см» for the model's card: «ширина 22 см, висота 13 см» and a note about a flat bag (owner's test, 2026-12-29). */
export const describeDimensions = (size: string): string => replaceTriples({ text: size, flatNote: `(${FLAT_NOTE})` });

/** The same for what the client reads; «глибина 1 см» sounds as if nothing fits in, so it is left out. */
function forClient(text: string): string {
  const worded = replaceTriples({ text, flatNote: '' }).replace(FLAT_IN_TEXT, '').replace(PAIR, 'ширина $1 см, висота $2 см');
  // «Цей клатч плаский: … глибина 6 см» (rehearsal, 2026-12-29).
  return FLAT_WORD.test(worded) && REAL_DEPTH.test(worded) ? worded.replace(CALLED_FLAT, '') : worded;
}

export function wordSizes(reply: JuniorReply): JuniorReply {
  const offers = reply.offers?.map((offer) => ({ ...offer, text: forClient(offer.text) }));
  return { ...reply, text: forClient(reply.text), ...(offers ? { offers } : {}) };
}
