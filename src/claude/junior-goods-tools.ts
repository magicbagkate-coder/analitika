import type Anthropic from '@anthropic-ai/sdk';

export type ProductLookup = (params: { query: string; maxPrice?: number }) => string;
/** Small preview URLs of a model's photos, in photo-base order (number = index + 1); empty if the model is unknown. */
export type PhotoPreviews = (article: string) => string[];
export type GoodsAccess = { lookup: ProductLookup; previews: PhotoPreviews };
type ResultContent = string | Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam>;

export const SEARCH_TOOL = 'search_products';
export const PHOTOS_TOOL = 'view_photos';
/** Four small photos per look: enough to compare, and every image costs time and tokens (owner, 2026-12-10: «долго», «не доллар на диалог»). */
const PHOTOS_PER_VIEW = 4;

/** The two tools that look the goods up, shared by Alina and the model identifier she escalates to. */
export const GOODS_TOOLS: Anthropic.Tool[] = [
  {
    name: SEARCH_TOOL,
    description: 'Find bags in stock by article, size ("16/9,5/23") or 1С words (kind, details, colour, material). Returns colours in stock with quantity, size, photo count.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Article (e.g. M1103), a size, or Ukrainian 1С words: "бочонок карм попереду шоколад шкіра".' },
        maxPrice: { type: 'integer', description: 'Optional budget limit in UAH.' },
      },
      required: ['query'],
    },
  },
  {
    name: PHOTOS_TOOL,
    description: 'Look at the photos of a model (4 at a time): to compare with the client photo, or to choose what to send.',
    input_schema: {
      type: 'object',
      properties: {
        article: { type: 'string', description: 'Model key from search_products.' },
        fromNumber: { type: 'integer', description: 'First photo number to show, 1 by default.' },
      },
      required: ['article'],
    },
  },
];

/** The result of a goods tool call, or null when the call is for another tool. */
export function runGoodsTool(call: Anthropic.ToolUseBlock, access: GoodsAccess): ResultContent | null {
  const input = call.input as { query?: unknown; maxPrice?: unknown; article?: unknown; fromNumber?: unknown };
  if (call.name === SEARCH_TOOL) {
    const query = typeof input.query === 'string' ? input.query : '';
    const maxPrice = typeof input.maxPrice === 'number' && input.maxPrice > 0 ? input.maxPrice : undefined;
    return query.trim().length === 0 ? 'Порожній запит.' : access.lookup({ query, maxPrice });
  }
  if (call.name !== PHOTOS_TOOL) return null;
  const article = typeof input.article === 'string' ? input.article : '';
  const from = typeof input.fromNumber === 'number' && input.fromNumber >= 1 ? Math.round(input.fromNumber) : 1;
  const urls = access.previews(article);
  if (urls.length === 0) return `Фото моделі "${article}" немає.`;
  const shown = urls.slice(from - 1, from - 1 + PHOTOS_PER_VIEW);
  const blocks = shown.flatMap((url, index): Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam> => [{ type: 'text', text: `Фото ${from + index}:` }, { type: 'image', source: { type: 'url', url } }]);
  return [{ type: 'text', text: `Модель ${article}: всього ${urls.length} фото, показано ${from}-${from + shown.length - 1}.` }, ...blocks];
}
