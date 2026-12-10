import Anthropic from '@anthropic-ai/sdk';
import { Injectable, Logger } from '@nestjs/common';

import type { Playbook } from '../junior-manager/shop-data.types';

import { AppConfigService } from '../config/app-config.service';
import { createAnthropicClient, withHardTimeout } from './anthropic-client';
import { buildJuniorInstructions } from './junior-manager-prompt';

const SEARCH_TOOL = 'search_products';
const REPLY_TOOL = 'send_reply';
const PHOTOS_TOOL = 'view_photos';
const EXPERT_TOOL = 'ask_photo_expert';
const PHOTOS_PER_VIEW = 6;
const MAX_STEPS = 8;
const MAX_TEXT_LENGTH = 1200;
export type JuniorHandoff = 'none' | 'order' | 'manager';
const HANDOFFS: JuniorHandoff[] = ['none', 'order', 'manager'];
export type JuniorReply = { text: string; modelKey: string; photosArticle: string; photoNumbers: number[]; sendOrderForm: boolean; handoff: JuniorHandoff; handoffReason: string };
export type ProductLookup = (params: { query: string; maxPrice?: number }) => string;
/** Small preview URLs of a model's photos, in photo-base order (number = index + 1); empty if the model is unknown. */
export type PhotoPreviews = (article: string) => string[];
/** A stronger model looks at the model's photos and answers only when sure. */
export type PhotoExpert = (params: { article: string; question: string }) => Promise<string>;
/** A photo the client sent, downloaded by the server: Instagram's CDN refuses Anthropic's fetcher (robots.txt, 2026-12-10). */
export type ClientImage = { mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'; data: string };
/**
 * knownModel: the card of the model this chat is about, as Alina identified it earlier (empty if none yet).
 * greetingSent: the system sends the greeting and the video card right before this reply.
 */
export type ReplyToClientParams = { transcript: string; greetingSent: boolean; knownModel: string; playbooks: Playbook[]; clientImages: ClientImage[]; lookup: ProductLookup; previews: PhotoPreviews; expert: PhotoExpert };

type ReplyInput = { text?: unknown; modelKey?: unknown; photosArticle?: unknown; photoNumbers?: unknown; sendOrderForm?: unknown; handoff?: unknown; handoffReason?: unknown };
type PhotosInput = { article?: unknown; fromNumber?: unknown };
type ExpertInput = { article?: unknown; question?: unknown };
type SearchInput = { query?: unknown; maxPrice?: unknown };

/**
 * The junior-manager agent's brain (owner, 2026-12-10): reads the dialog, looks goods up through search_products as
 * often as it needs, and ends with one send_reply. It never sends anything itself — the caller does.
 */
@Injectable()
export class ClaudeJuniorManagerService {
  private readonly logger = new Logger(ClaudeJuniorManagerService.name);
  private readonly client: Anthropic;

  constructor(private readonly appConfig: AppConfigService) {
    this.client = createAnthropicClient(this.appConfig.getAnthropicApiKey());
  }

  async replyToClient(params: ReplyToClientParams): Promise<JuniorReply> {
    try {
      return await this.runAgent(params, params.clientImages);
    } catch (error) {
      if (params.clientImages.length === 0) throw error;
      // An Instagram CDN link may be expired or closed to outsiders: the dialog text alone is better than no answer.
      this.logger.warn(`Retrying without the client's images: ${(error as Error).message}`);
      return this.runAgent(params, []);
    }
  }

  private async runAgent(params: ReplyToClientParams, clientImages: ClientImage[]): Promise<JuniorReply> {
    const images: Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam> = clientImages.flatMap((image, index): Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam> => [
      { type: 'text', text: `Фото від клієнтки №${index + 1} (з її останніх повідомлень):` },
      { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } },
    ]);
    const known = params.knownModel ? `МОДЕЛЬ ЦІЄЇ РОЗМОВИ (ти визначила її раніше):\n${params.knownModel}\n\n` : '';
    // Without this she wrote «Вітаю знову» right after the system's own greeting (2026-12-10).
    const greeting = params.greetingSent ? 'Привітання від Аліни і відеовізитку система надішле ПЕРЕД твоїм текстом — сама не вітайся.' : 'Ти вже віталась у цій розмові — не вітайся знову.';
    const messages: Anthropic.MessageParam[] = [{ role: 'user', content: [...images, { type: 'text', text: `${known}ПЕРЕПИСКА (старі зверху):\n${params.transcript}\n\n${greeting}\nНапиши наступну відповідь клієнтці.` }] }];

    for (let step = 0; step < MAX_STEPS; step += 1) {
      const response = await withHardTimeout(
        this.client.messages.create({
          model: this.appConfig.getJuniorManagerModel(),
          max_tokens: 3000,
          system: [{ type: 'text', text: buildJuniorInstructions(params.playbooks), cache_control: { type: 'ephemeral' } }],
          tools: this.buildTools(),
          // Opus takes no forced tool choice: a turn without a tool call is answered with a reminder below.
          tool_choice: { type: 'auto' },
          messages,
        }),
        'ClaudeJuniorManagerService.replyToClient',
      );
      const calls = response.content.filter((block): block is Anthropic.ToolUseBlock => block.type === 'tool_use');
      const reply = calls.find((call) => call.name === REPLY_TOOL);
      if (reply) return this.parseReply(reply.input as ReplyInput);
      if (calls.length === 0) {
        messages.push({ role: 'assistant', content: response.content });
        messages.push({ role: 'user', content: 'Відповідь клієнтці дай ТІЛЬКИ викликом send_reply.' });
        continue;
      }

      messages.push({ role: 'assistant', content: response.content });
      messages.push({ role: 'user', content: await Promise.all(calls.map((call) => this.runTool({ call, params }))) });
    }
    throw new Error('Junior manager did not reply within the step limit');
  }

  private async runTool(params: { call: Anthropic.ToolUseBlock; params: ReplyToClientParams }): Promise<Anthropic.ToolResultBlockParam> {
    const { call } = params;
    if (call.name === EXPERT_TOOL) return { type: 'tool_result', tool_use_id: call.id, content: await this.askExpert(call.input as ExpertInput, params.params.expert) };
    if (call.name === PHOTOS_TOOL) return { type: 'tool_result', tool_use_id: call.id, content: this.showPhotos(call.input as PhotosInput, params.params.previews) };
    return { type: 'tool_result', tool_use_id: call.id, content: this.runSearch(call.input as SearchInput, params.params.lookup) };
  }

  /** The agent looks at the photos before choosing (owner, 2026-12-09: a back view with screws was sent; colours must match). */
  private showPhotos(input: PhotosInput, previews: PhotoPreviews): Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam> {
    const article = typeof input.article === 'string' ? input.article : '';
    const from = typeof input.fromNumber === 'number' && input.fromNumber >= 1 ? Math.round(input.fromNumber) : 1;
    const urls = previews(article);
    if (urls.length === 0) return [{ type: 'text', text: `Фото моделі "${article}" немає.` }];
    const shown = urls.slice(from - 1, from - 1 + PHOTOS_PER_VIEW);
    const blocks = shown.flatMap((url, index): Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam> => [{ type: 'text', text: `Фото ${from + index}:` }, { type: 'image', source: { type: 'url', url } }]);
    return [{ type: 'text', text: `Модель ${article}: всього ${urls.length} фото, показано ${from}-${from + shown.length - 1}.` }, ...blocks];
  }

  private async askExpert(input: ExpertInput, expert: PhotoExpert): Promise<string> {
    const article = typeof input.article === 'string' ? input.article : '';
    const question = typeof input.question === 'string' ? input.question : '';
    return article && question ? expert({ article, question }) : 'Потрібні article і question.';
  }

  private runSearch(input: SearchInput, lookup: ProductLookup): string {
    const query = typeof input.query === 'string' ? input.query : '';
    const maxPrice = typeof input.maxPrice === 'number' && input.maxPrice > 0 ? input.maxPrice : undefined;
    return query.trim().length === 0 ? 'Порожній запит.' : lookup({ query, maxPrice });
  }

  /** A forced tool call is not a type guarantee (2026-09-15 incident): every field is checked before anything is sent. */
  private parseReply(input: ReplyInput): JuniorReply {
    const text = typeof input.text === 'string' ? input.text.trim() : '';
    const handoff = HANDOFFS.find((value) => value === input.handoff) ?? 'none';
    if (text.length > MAX_TEXT_LENGTH) throw new Error('Junior manager reply is too long');
    if (text.length === 0 && handoff !== 'order') throw new Error('Junior manager reply is empty');
    return {
      text,
      modelKey: typeof input.modelKey === 'string' ? input.modelKey.trim() : '',
      photosArticle: typeof input.photosArticle === 'string' ? input.photosArticle.trim() : '',
      photoNumbers: (String(input.photoNumbers ?? '').match(/\d+/g) ?? []).map(Number).filter((n) => n >= 1).slice(0, 4),
      sendOrderForm: input.sendOrderForm === true,
      handoff,
      handoffReason: typeof input.handoffReason === 'string' ? input.handoffReason.trim() : '',
    };
  }

  private buildTools(): Anthropic.Tool[] {
    return [
      {
        name: SEARCH_TOOL,
        description: 'Find bags in stock by article or by words (kind, colour, material, brand). Returns price, colours in stock with quantity, size, photo count.',
        input_schema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Article (e.g. M1103) or Ukrainian words: "чорна шкіряна кросбоді".' },
            maxPrice: { type: 'integer', description: 'Optional budget limit in UAH.' },
          },
          required: ['query'],
        },
      },
      {
        name: PHOTOS_TOOL,
        description: 'Look at the photos of a model (6 at a time) before choosing which to send: front view, the colour the client wants.',
        input_schema: {
          type: 'object',
          properties: {
            article: { type: 'string', description: 'Model key from search_products.' },
            fromNumber: { type: 'integer', description: 'First photo number to show, 1 by default.' },
          },
          required: ['article'],
        },
      },
      {
        name: EXPERT_TOOL,
        description: 'When the client asks what only the photos can show (compartments, pockets inside, how it closes) and the data has no answer: a stronger model studies the photos and answers only if sure.',
        input_schema: {
          type: 'object',
          properties: {
            article: { type: 'string', description: 'Model key from search_products.' },
            question: { type: 'string', description: 'The client question, in Ukrainian.' },
          },
          required: ['article', 'question'],
        },
      },
      {
        name: REPLY_TOOL,
        description: 'The next answer to the client. Call exactly once, at the end.',
        input_schema: {
          type: 'object',
          properties: {
            text: { type: 'string', description: 'The message in Ukrainian, 1-3 short lines. Empty only when handoff is "order".' },
            modelKey: { type: 'string', description: 'Key (from search_products) of the model the client is choosing now, if you are sure; empty otherwise.' },
            photosArticle: { type: 'string', description: 'Model key from search_products whose photos to send after the text; empty for none.' },
            photoNumbers: { type: 'string', description: 'Numbers of 1-4 photos you looked at with view_photos, e.g. "2, 5"; empty for none.' },
            sendOrderForm: { type: 'boolean', description: 'True when the client agreed to buy: the order form follows the text.' },
            handoff: { type: 'string', enum: [...HANDOFFS], description: 'order = she filled in the form; manager = a person must take over; none = go on.' },
            handoffReason: { type: 'string', description: 'In Russian, for the owner: why the chat is handed over. Empty for none.' },
          },
          required: ['text', 'modelKey', 'photosArticle', 'photoNumbers', 'sendOrderForm', 'handoff', 'handoffReason'],
        },
      },
    ];
  }
}
