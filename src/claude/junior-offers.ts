import { softenMissingPhrases } from './soften-missing-phrases';

/** One bag Alina suggests: it goes out as its own short message with its photo right after it (owner, 2026-12-28). */
export type JuniorOffer = { text: string; article: string; colour: string };

type OfferInput = { text?: unknown; article?: unknown; colour?: unknown };

const MAX_OFFERS = 3;
const readText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Warehouse words from 1С are not for clients: «поцілуйчик» is a «фермуар» (owner, 2026-12-14). */
export const cleanClientText = (text: string): string => softenMissingPhrases(text.trim().replace(/«?поцілуйчик[а-яіїєґ]*»?/gi, 'фермуар'));

export const OFFERS_SCHEMA = {
  type: 'array',
  description: 'Bags you suggest for her choice, 1-3. Each goes out as a separate message, and the system sends its photo right after it. Empty when you suggest nothing new.',
  items: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'One short line in Ukrainian about THIS bag only: kind, material, price (and size if she asked). No promise of a photo.' },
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
