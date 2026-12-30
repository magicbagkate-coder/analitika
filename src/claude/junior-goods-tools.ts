import type Anthropic from '@anthropic-ai/sdk';

import { sameColour } from '../junior-manager/photo-menu';

export type ProductLookup = (params: { query: string; maxPrice?: number; /** Also by its article only a bag of the size she asked for. */ mustFit?: boolean }) => string;
/** A small preview of one catalogue photo with what it shows (colour and view) once it is tagged. */
/** Where the picture comes from: a small public copy, or the bytes of an arrival photo (those are only for recognition, never sent). */
export type PhotoSource = { type: 'url'; url: string } | { type: 'base64'; media_type: 'image/jpeg' | 'image/png'; data: string };
export type PhotoPreview = { source: PhotoSource; colour?: string; view?: string; sameModel?: string; reference?: boolean };
/** Previews of a model's photos, in photo-base order (number = index + 1); empty if the model is unknown. */
export type PhotoPreviews = (article: string) => PhotoPreview[];
export type GoodsAccess = { lookup: ProductLookup; previews: PhotoPreviews };
export type ResultBlocks = Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam>;
export type ResultContent = string | ResultBlocks;
/** Only the name and the input are read: a Gemini function call fits as well as a Claude tool_use block (2026-12-14). */
export type GoodsToolCall = Pick<Anthropic.ToolUseBlock, 'name' | 'input'>;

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
        fromNumber: { type: 'integer', description: 'First photo to show, 1 by default (counted inside the filtered list when colour or view is given).' },
        colour: { type: 'string', description: 'Only photos of this colour: the colour word of an in-stock variant, e.g. "COFFEE", "D.APRICOT", "BLACK".' },
        view: { type: 'string', description: 'Only this kind of shot: front, side, back, open (bag opened, the inside is visible), detail, on_model.' },
      },
      required: ['article'],
    },
  },
];

/** The result of a goods tool call, or null when the call is for another tool. */
export function runGoodsTool(call: GoodsToolCall, access: GoodsAccess): ResultContent | null {
  const input = call.input as { query?: unknown; maxPrice?: unknown; article?: unknown; fromNumber?: unknown; colour?: unknown; view?: unknown };
  if (call.name === SEARCH_TOOL) {
    const query = typeof input.query === 'string' ? input.query : '';
    const maxPrice = typeof input.maxPrice === 'number' && input.maxPrice > 0 ? input.maxPrice : undefined;
    return query.trim().length === 0 ? 'Порожній запит.' : access.lookup({ query, maxPrice });
  }
  if (call.name !== PHOTOS_TOOL) return null;
  const article = typeof input.article === 'string' ? input.article : '';
  const from = typeof input.fromNumber === 'number' && input.fromNumber >= 1 ? Math.round(input.fromNumber) : 1;
  const previews = access.previews(article);
  if (previews.length === 0) return `Фото моделі "${article}" немає.`;
  return showPhotos({ article, previews, from, colour: typeof input.colour === 'string' ? input.colour : '', view: typeof input.view === 'string' ? input.view : '' });
}

/** Four photos of the model, optionally only one colour and/or one kind of shot (owner, 2026-12-11: «почему она не нашла сумку раскрытую?»). */
function showPhotos(params: { article: string; previews: PhotoPreview[]; from: number; colour: string; view: string }): ResultContent {
  const { article, previews, from, colour, view } = params;
  const numbered = previews.map((preview, index) => ({ ...preview, number: index + 1 }));
  const filtered = numbered.filter((item) => (colour === '' || sameColour(item.colour ?? '', colour)) && (view === '' || item.view === view) && !(item.view === 'open' && item.sameModel !== 'yes'));
  if (filtered.length === 0) return `Фото моделі "${article}" з такими ознаками (колір "${colour}", вид "${view}") немає: такого фото в базі немає. Більше цей колір не шукай і інші фільтри не пробуй: відповідай без фото цього кольору (опиши словами), а менеджер надішле фото.`;
  const shown = filtered.slice(from - 1, from - 1 + PHOTOS_PER_VIEW);
  const label = (item: (typeof numbered)[number]): string => (item.reference ? `Фото з приходу ${item.number} (ТІЛЬКИ для розпізнавання моделі, клієнтці НЕ надсилати; на ньому можуть бути кілька кольорів):` : `Фото ${item.number}${item.colour ? ` (колір ${item.colour}, вид ${item.view})` : ''}:`);
  const blocks = shown.flatMap((item): Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam> => [{ type: 'text', text: label(item) }, { type: 'image', source: item.source }]);
  const range = `${from}-${from + shown.length - 1}`;
  const filter = colour || view ? ` з потрібними ознаками (${filtered.length} шт)` : '';
  return [{ type: 'text', text: `Модель ${article}: всього ${previews.length} фото${filter}, показано ${range}.` }, ...blocks];
}
