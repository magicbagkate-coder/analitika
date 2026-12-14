import Anthropic from '@anthropic-ai/sdk';
import { Injectable, Logger } from '@nestjs/common';

import type { Playbook } from '../junior-manager/shop-data.types';
import type { PhotoPreviews, ProductLookup } from './junior-goods-tools';

import { AppConfigService } from '../config/app-config.service';
import { createAnthropicClient, withHardTimeout } from './anthropic-client';
import { GOODS_TOOLS, runGoodsTool } from './junior-goods-tools';
import { buildJuniorInstructions, buildPlaybookBlock } from './junior-manager-prompt';
import { softenMissingPhrases } from './soften-missing-phrases';
import { estimateCostUsd } from './usage-cost';

const REPLY_TOOL = 'send_reply';
const IDENTIFY_TOOL = 'ask_claude_identify';
const MAX_STEPS = 8;
const MAX_TEXT_LENGTH = 1200;

export type JuniorHandoff = 'none' | 'order' | 'manager';
const HANDOFFS: JuniorHandoff[] = ['none', 'order', 'manager'];
export type JuniorReply = { text: string; modelKey: string; photosArticle: string; photoNumbers: number[]; sendOrderForm: boolean; handoff: JuniorHandoff; handoffReason: string };
/** A photo the client sent, downloaded by the server: Instagram's CDN refuses Anthropic's fetcher (robots.txt, 2026-12-10). */
export type ClientImage = { mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'; data: string };
/** Escalation to the strongest model: "which bag is this at all". Questions only photos can answer go to a person (owner, 2026-12-11). */
export type Escalations = {
  identify: (question: string) => Promise<string>;
};
/**
 * knownModel: the card of the model this chat is about, as Alina identified it earlier (empty if none yet).
 * greetingSent: the system sends the greeting and the video card right before this reply.
 */
/** identification: what the strongest model made of the client's new photo, decided by code before Alina writes (empty without a photo). */
/** similarReplies: what our managers answered to the closest real client messages (empty if none). */
export type ReplyToClientParams = {
  identification: string;
  similarReplies: string;
  transcript: string;
  greetingSent: boolean;
  knownModel: string;
  playbooks: Playbook[];
  clientImages: ClientImage[];
  lookup: ProductLookup;
  previews: PhotoPreviews;
  escalations: Escalations;
};

type ReplyInput = { text?: unknown; modelKey?: unknown; photosArticle?: unknown; photoNumbers?: unknown; sendOrderForm?: unknown; handoff?: unknown; handoffReason?: unknown };
type EscalationInput = { question?: unknown };
type ResultContent = string | Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam>;

/**
 * The junior-manager agent's brain (owner, 2026-12-10): reads the dialog, looks goods up as often as it needs, turns to
 * the strongest model when it cannot tell the bag («сначала к Клоду, потом к менеджеру»), and ends with one send_reply.
 * It runs on the everyday model; the strong one only recognises (owner: «не так, чтобы мы обанкротились»).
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
      this.logger.warn(`Retrying without the client's images: ${(error as Error).message}`);
      return this.runAgent(params, []);
    }
  }

  private async runAgent(params: ReplyToClientParams, clientImages: ClientImage[]): Promise<JuniorReply> {
    // Once the strongest model has read the screenshot, its answer is in the prompt: re-sending the picture on every step cost a quarter of a turn (2026-12-11).
    const visibleImages = params.identification ? [] : clientImages;
    const images = visibleImages.flatMap((image, index): Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam> => [
      { type: 'text', text: `Фото від клієнтки №${index + 1} (з її останніх повідомлень):` },
      { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } },
    ]);
    const known = params.knownModel ? `МОДЕЛЬ ЦІЄЇ РОЗМОВИ (визначена розпізнаванням або тобою раніше; ціна, кольори і номери фото — звідси):\n${params.knownModel}\n\n` : '';
    // She once described a different bag from a screenshot on her own (2026-12-10): a photo is recognised by the strongest model first.
    const identified = params.identification
      ? `РОЗПІЗНАВАННЯ ФОТО КЛІЄНТКИ (Claude Opus — головне джерело про сумку на фото):\n${params.identification}\nВиконуй ДІЮ з розпізнавання дослівно. Якщо Claude не впевнений і кандидатів немає — НЕ називай модель і НЕ надсилай фото: спитай клієнтку (назва чи ціна з допису) або handoff=manager.\n\n`
      : '';
    // Without this she wrote «Вітаю знову» right after the system's own greeting (2026-12-10).
    const greeting = params.greetingSent ? 'Привітання від Аліни і відеовізитку система надішле ПЕРЕД твоїм текстом — сама не вітайся.' : 'Ти вже віталась у цій розмові — не вітайся знову.';
    // The situations of this turn: cached after the first step, so the next steps of the turn read them cheaply.
    const experience = buildPlaybookBlock(params.playbooks);
    const experienceBlock: Anthropic.TextBlockParam[] = experience ? [{ type: 'text', text: experience, cache_control: { type: 'ephemeral' } }] : [];
    // The whole first message (dialog, photos, examples) is marked for the cache: the next steps of the turn read it at a tenth of the price.
    const task: Anthropic.TextBlockParam = { type: 'text', text: `${identified}${known}${params.similarReplies}ПЕРЕПИСКА (старі зверху):\n${params.transcript}\n\n${greeting}\nНапиши наступну відповідь клієнтці.`, cache_control: { type: 'ephemeral' } };
    const messages: Anthropic.MessageParam[] = [{ role: 'user', content: [...experienceBlock, ...images, task] }];

    let turnCostUsd = 0;
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const response = await withHardTimeout(
        this.client.messages.create({
          model: this.appConfig.getJuniorManagerModel(),
          max_tokens: 2000,
          system: [{ type: 'text', text: buildJuniorInstructions(), cache_control: { type: 'ephemeral' } }],
          tools: [...GOODS_TOOLS, ...this.buildTools()],
          tool_choice: { type: 'any' },
          messages,
        }),
        'ClaudeJuniorManagerService.replyToClient',
      );
      const calls = response.content.filter((block): block is Anthropic.ToolUseBlock => block.type === 'tool_use');
      const usage = response.usage;
      // Token counts per step, to tell the owner what a dialog really costs (2026-12-10).
      this.logger.log(`Alina step ${step + 1}: in ${usage.input_tokens} cached ${usage.cache_read_input_tokens ?? 0} written ${usage.cache_creation_input_tokens ?? 0} out ${usage.output_tokens}`);
      turnCostUsd += estimateCostUsd({ tier: 'sonnet', usage });
      calls.forEach((call) => this.logger.log(`Alina tool ${call.name}: ${JSON.stringify(call.input).slice(0, 300)}`));
      const reply = calls.find((call) => call.name === REPLY_TOOL);
      if (reply) {
        this.logger.log(`Alina turn cost ≈ $${turnCostUsd.toFixed(3)} (${step + 1} steps, without the recognition)`);
        return this.parseReply(reply.input as ReplyInput);
      }
      if (calls.length === 0) throw new Error(`Junior manager gave no tool call (stop_reason: ${response.stop_reason})`);

      messages.push({ role: 'assistant', content: response.content });
      messages.push({ role: 'user', content: await Promise.all(calls.map(async (call) => ({ type: 'tool_result' as const, tool_use_id: call.id, content: await this.runTool(call, params) }))) });
    }
    throw new Error('Junior manager did not reply within the step limit');
  }

  private async runTool(call: Anthropic.ToolUseBlock, params: ReplyToClientParams): Promise<ResultContent> {
    const goods = runGoodsTool(call, params);
    if (goods !== null) return goods;
    const input = call.input as EscalationInput;
    const question = typeof input.question === 'string' ? input.question : '';
    return call.name === IDENTIFY_TOOL && question ? params.escalations.identify(question) : 'Невідомий інструмент.';
  }

  /** A forced tool call is not a type guarantee (2026-09-15 incident): every field is checked before anything is sent. */
  private parseReply(input: ReplyInput): JuniorReply {
    const text = typeof input.text === 'string' ? softenMissingPhrases(input.text.trim()) : '';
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
        name: IDENTIFY_TOOL,
        description: 'You cannot tell which bag the client means (screenshot, photo, reel): the strongest model sees her photos, searches and compares, and names the model or says it is not sure. Use BEFORE handing over to a manager.',
        input_schema: { type: 'object', properties: { question: { type: 'string', description: 'What is unclear, in Ukrainian.' } }, required: ['question'] },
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
