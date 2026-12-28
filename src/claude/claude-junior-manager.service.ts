import Anthropic from '@anthropic-ai/sdk';
import { Injectable, Logger } from '@nestjs/common';

import type { Playbook } from '../junior-manager/shop-data.types';
import type { PhotoPreviews, ProductLookup, ResultContent } from './junior-goods-tools';
import type { JuniorReply, ReplyInput } from './junior-reply-shared';

import { AppConfigService } from '../config/app-config.service';
import { createAnthropicClient, withHardTimeout } from './anthropic-client';
import { GOODS_TOOLS, runGoodsTool } from './junior-goods-tools';
import { buildJuniorInstructions, buildPlaybookBlock } from './junior-manager-prompt';
import { buildJuniorReplyTools, buildTurnTask, IDENTIFY_TOOL, parseJuniorReply, REPLY_TOOL } from './junior-reply-shared';
import { estimateCostUsd } from './usage-cost';

export type { JuniorHandoff, JuniorReply } from './junior-reply-shared';

const MAX_STEPS = 8;

/** A photo the client sent, downloaded by the server: Instagram's CDN refuses Anthropic's fetcher (robots.txt, 2026-12-10). */
export type ClientImage = { mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'; data: string };
/** Escalation to the strongest model: "which bag is this at all". Questions only photos can answer go to a person (owner, 2026-12-11). */
export type Escalations = {
  identify: (question: string) => Promise<string>;
};
/**
 * knownModel: the card of the model this chat is about, as Alina identified it earlier (empty if none yet).
 * greetingSent: the system sends the greeting and the video card right before this reply.
 * identification: what the strongest model made of the client's new photo, decided by code before Alina writes (empty without a photo).
 * similarReplies: what our managers answered to the closest real client messages (empty if none).
 */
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
  /** Her messages of this turn, shown apart so the reply answers them (2026-12-14). */
  lastClientText?: string;
  /** Cards of the bags she was already offered in this conversation (2026-12-28). */
  offeredModels?: string;
};

type EscalationInput = { question?: unknown };

/** The escalation and the goods tools, the same for every model that writes Alina's replies. */
export async function runJuniorTool(params: { name: string; input: unknown; turn: ReplyToClientParams }): Promise<ResultContent> {
  const goods = runGoodsTool({ name: params.name, input: params.input }, params.turn);
  if (goods !== null) return goods;
  const question = typeof (params.input as EscalationInput)?.question === 'string' ? (params.input as { question: string }).question : '';
  return params.name === IDENTIFY_TOOL && question ? params.turn.escalations.identify(question) : 'Невідомий інструмент.';
}

/**
 * The junior-manager agent's brain on Claude (owner, 2026-12-10): reads the dialog, looks goods up as often as it needs,
 * turns to the recognising model when it cannot tell the bag, and ends with one send_reply. Since 2026-12-14 Gemini
 * Flash-Lite writes the replies (JuniorReplyService); this one is the fallback when Gemini fails.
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
    // The situations of this turn: cached after the first step, so the next steps of the turn read them cheaply.
    const experience = buildPlaybookBlock(params.playbooks);
    const experienceBlock: Anthropic.TextBlockParam[] = experience ? [{ type: 'text', text: experience, cache_control: { type: 'ephemeral' } }] : [];
    // The whole first message (dialog, photos, examples) is marked for the cache: the next steps of the turn read it at a tenth of the price.
    const task: Anthropic.TextBlockParam = { type: 'text', text: buildTurnTask(params), cache_control: { type: 'ephemeral' } };
    const messages: Anthropic.MessageParam[] = [{ role: 'user', content: [...experienceBlock, ...images, task] }];

    let turnCostUsd = 0;
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const response = await withHardTimeout(
        this.client.messages.create({
          model: this.appConfig.getJuniorManagerModel(),
          max_tokens: 2000,
          system: [{ type: 'text', text: buildJuniorInstructions(), cache_control: { type: 'ephemeral' } }],
          tools: [...GOODS_TOOLS, ...buildJuniorReplyTools()],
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
        return parseJuniorReply(reply.input as ReplyInput);
      }
      if (calls.length === 0) throw new Error(`Junior manager gave no tool call (stop_reason: ${response.stop_reason})`);

      messages.push({ role: 'assistant', content: response.content });
      messages.push({ role: 'user', content: await Promise.all(calls.map(async (call) => ({ type: 'tool_result' as const, tool_use_id: call.id, content: await runJuniorTool({ name: call.name, input: call.input, turn: params }) }))) });
    }
    throw new Error('Junior manager did not reply within the step limit');
  }
}
