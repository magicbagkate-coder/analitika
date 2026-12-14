import type Anthropic from '@anthropic-ai/sdk';
import { Logger } from '@nestjs/common';

import type { ResultContent } from '../claude/junior-goods-tools';
import type { GeminiFunctionDeclaration, GeminiPart } from './gemini.types';

const PHOTO_TIMEOUT_MS = 20_000;
const logger = new Logger('GoodsResultParts');

/** The same stock tools Claude gets, in Gemini's declaration shape (the JSON schemas are compatible). */
export function toFunctionDeclarations(tools: Anthropic.Tool[]): GeminiFunctionDeclaration[] {
  return tools.map((tool) => ({ name: tool.name, description: tool.description ?? '', parameters: tool.input_schema }));
}

/** A goods tool result as Gemini parts: text stays text, catalogue photos are downloaded (Gemini does not fetch our URLs itself). */
export async function toGeminiParts(result: ResultContent): Promise<GeminiPart[]> {
  if (typeof result === 'string') return [{ text: result }];
  const parts: GeminiPart[] = [];
  for (const block of result) parts.push(block.type === 'text' ? { text: block.text } : await toInlineImage(block.source));
  return parts;
}

async function toInlineImage(source: Anthropic.ImageBlockParam['source']): Promise<GeminiPart> {
  if (source.type === 'base64') return { inline_data: { mime_type: source.media_type, data: source.data } };
  if (source.type !== 'url') return { text: '(фото недоступне)' };
  try {
    const response = await fetch(source.url, { signal: AbortSignal.timeout(PHOTO_TIMEOUT_MS) });
    if (!response.ok) return { text: '(фото недоступне)' };
    const mimeType = response.headers.get('content-type')?.split(';')[0] || 'image/jpeg';
    return { inline_data: { mime_type: mimeType, data: Buffer.from(await response.arrayBuffer()).toString('base64') } };
  } catch (error) {
    // One missing preview must not stop recognition; the model is told and compares the rest.
    logger.warn(`Catalogue photo not loaded for Gemini: ${(error as Error).message}`);
    return { text: '(фото недоступне)' };
  }
}
