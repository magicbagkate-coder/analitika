import { softenMissingPhrases } from './soften-missing-phrases';

/** One bag Alina suggests: it goes out as its own short message with its photo right after it (owner, 2026-12-28). */
export type JuniorOffer = { text: string; article: string; colour: string };

type OfferInput = { text?: unknown; article?: unknown; colour?: unknown };

/** More than are shown: the code leaves the first three that are in stock and have a photo. */
const MAX_OFFERS = 6;
const readText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Warehouse words from 1С are not for clients: «поцілуйчик» is a «фермуар» (owner, 2026-12-14). */
export const cleanClientText = (text: string): string =>
  softenMissingPhrases(
    text
      .trim()
      // «Мал 19 см з гладкої шкіри»: a 1С shortening instead of a word (rehearsal, 2026-12-30).
      .replace(/^мал\.?\s+\d+\s*см(?=\s)/i, 'Маленька сумочка')
      .replace(/«?поцілуйчик[а-яіїєґ]*»?/gi, 'фермуар')
      .replace(/поцілун(?:чик|ок|к)(ом|а)?(?![а-яіїєґ])/gi, (_, ending?: string) => `фермуар${ending ?? ''}`)
      // «Сумка-клапан» is not a word a client knows (owner, 2026-12-28: «как-то не очень грамотно»).
      .replace(/(с)умк([аиуі])-(клапан|планшет|кошик|боулер|коробк)[а-яіїєґ]*/gi, '$1умочк$2')
      // «На блискавці спереду спереду» (rehearsal, 2026-12-30).
      .replace(/(?<![\p{L}])(\p{L}{4,})\s+\1(?![\p{L}])/giu, '$1'),
  );

export const OFFERS_SCHEMA = {
  type: 'array',
  description: 'Bags you suggest for her choice: give 4-5 candidates, the best first; the system shows the first three that are in stock and have a photo of that colour. Each goes out as a separate message, and the system sends its photo right after it. Empty when you suggest nothing new.',
  items: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'One or two short, natural sentences in correct Ukrainian about THIS bag only, the way a friendly manager writes, naming its colour and one detail WRITTEN IN ITS CARD (never guess the clasp, the metal colour or the strap), ending with the price, 20 words at most. Check the grammar ("дві ручки", not "два ручки"). Not a stock line with dashes and commas. Example: "Замшева сумочка шоколадного кольору, закривається на поворотний замочок 🤎 Вартість 2800 грн". Add the size only if she asked about size or what fits. No promise of a photo.' },
      article: { type: 'string', description: 'Model key from search_products.' },
      colour: { type: 'string', description: 'Colour word of the in-stock variant to show, as in the card: "BLACK", "D.APRICOT".' },
    },
    required: ['text', 'article', 'colour'],
  },
};

/** Some models send a nested array as a JSON string (2026-12-10). */
function readList(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value.trim().startsWith('[')) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    throw new Error(`Junior manager offers are not JSON: ${(error as Error).message}`);
  }
}

export function parseOffers(value: unknown): JuniorOffer[] {
  return readList(value)
    .filter((item): item is OfferInput => typeof item === 'object' && item !== null)
    .map((item) => ({ text: cleanClientText(readText(item.text)), article: readText(item.article), colour: readText(item.colour) }))
    .filter((offer) => offer.text.length > 0 && offer.article.length > 0)
    .slice(0, MAX_OFFERS);
}
