import type Anthropic from '@anthropic-ai/sdk';
import { Injectable, Logger } from '@nestjs/common';

import type { ReplyToClientParams } from '../claude/claude-junior-manager.service';
import type { ResultContent } from '../claude/junior-goods-tools';
import type { JuniorReply, ReplyInput } from '../claude/junior-reply-shared';
import type { MistralMessage, MistralResponse, MistralUsage } from './mistral.types';

import { fetchWithRateLimit } from '../ai-limits/fetch-with-rate-limit';
import { describeUnusableOffers } from '../claude/check-offers';
import { runJuniorTool } from '../claude/claude-junior-manager.service';
import { GOODS_TOOLS } from '../claude/junior-goods-tools';
import { buildJuniorInstructions, buildPlaybookBlock } from '../claude/junior-manager-prompt';
import { buildJuniorReplyTools, buildTurnTask, parseJuniorReply, REPLY_TOOL } from '../claude/junior-reply-shared';
import { AppConfigService } from '../config/app-config.service';
import { buildReplyStructureGuide } from '../gemini/reply-structure-guide';
import { RateWindow } from '../sitniks-client/rate-window';

const MISTRAL_URL = 'https://api.mistral.ai/v1/chat/completions';
/** The account's limit is 120 requests a minute (read from the answer's headers, 2026-12-28). */
const REQUESTS_PER_MINUTE = { limit: 110, windowMs: 60_000 };
const MAX_STEPS = 8;
/** Enough for all her suggestions: with 300 the log hid which bag the checks had dropped (2026-12-29). */
const LOGGED_CHARS = 1500;
const REQUEST_TIMEOUT_MS = 90_000;
/** $ per million tokens for DeepSeek V4.1 Flash on Mistral (docs.mistral.ai/inference/pricing, read 2026-12-14). */
const RATES = { input: 0.3, cached: 0.007, output: 1.2 };

/**
 * Alina's replies written by DeepSeek V4.1 Flash, hosted by Mistral in the EU (owner, 2026-12-14: first place in the
 * blind test; tried after Gemini Flash-Lite repeated photos and answered poorly). Text only: the screenshot is already
 * recognised by Gemini Hydrogen, and photos in tool results reach it as their captions. Throws on any API failure:
 * JuniorReplyService then lets Claude answer.
 */
@Injectable()
export class MistralJuniorManagerService {
  private readonly logger = new Logger(MistralJuniorManagerService.name);

  private readonly requestWindow = new RateWindow(REQUESTS_PER_MINUTE);

  constructor(private readonly appConfig: AppConfigService) {}

  async replyToClient(params: ReplyToClientParams): Promise<JuniorReply> {
    const apiKey = this.appConfig.getMistralApiKey();
    if (!apiKey) throw new Error('MISTRAL_API_KEY is not set');
    const model = this.appConfig.getMistralReplyModel();
    const experience = buildPlaybookBlock(params.playbooks);
    const messages: MistralMessage[] = [
      { role: 'system', content: `${buildJuniorInstructions()}\n\n${buildReplyStructureGuide()}` },
      { role: 'user', content: [experience, buildTurnTask(params)].filter((text) => text.length > 0).join('\n\n') },
    ];
    const tools = [...GOODS_TOOLS, ...buildJuniorReplyTools()].map((tool: Anthropic.Tool) => ({ type: 'function', function: { name: tool.name, description: tool.description ?? '', parameters: tool.input_schema } }));

    let costUsd = 0;
    let wasCorrected = false;
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const response = await this.call({ apiKey, body: { model, messages, tools, tool_choice: 'any', max_tokens: 2000 } });
      costUsd += this.estimateCost(response.usage ?? {});
      const message = response.choices?.[0]?.message;
      if (!message) throw new Error(`Mistral ${model} returned no message`);
      const calls = message.tool_calls ?? [];
      calls.forEach((call) => this.logger.log(`Alina tool ${call.function.name}: ${call.function.arguments.slice(0, LOGGED_CHARS)}`));
      const reply = calls.find((call) => call.function.name === REPLY_TOOL);
      if (reply) {
        const parsed = parseJuniorReply(this.parseArguments(reply.function.arguments));
        const correction = wasCorrected ? null : describeUnusableOffers({ offers: parsed.offers ?? [], lookup: params.lookup, offeredModels: params.offeredModels });
        if (!correction) {
          this.logger.log(`Alina turn cost ≈ $${costUsd.toFixed(4)} (${step + 1} steps, ${model}, without the recognition)`);
          return parsed;
        }
        wasCorrected = true;
        this.logger.warn('Alina suggested only bags that cannot be shown: asked again');
        messages.push({ role: 'assistant', content: message.content ?? '', tool_calls: [reply] }, { role: 'tool', tool_call_id: reply.id, name: REPLY_TOOL, content: correction });
        continue;
      }
      if (calls.length === 0) throw new Error(`Mistral ${model} gave no tool call`);
      messages.push({ role: 'assistant', content: message.content ?? '', tool_calls: calls });
      for (const call of calls) {
        const result = await runJuniorTool({ name: call.function.name, input: this.parseArguments(call.function.arguments), turn: params });
        messages.push({ role: 'tool', tool_call_id: call.id, name: call.function.name, content: this.asText(result) });
      }
    }
    throw new Error('Junior manager did not reply within the step limit');
  }

  private async call(params: { apiKey: string; body: unknown }): Promise<MistralResponse> {
    await this.requestWindow.acquire();
    const response = await fetchWithRateLimit(() => fetch(MISTRAL_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${params.apiKey}` },
      body: JSON.stringify(params.body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }));
    const body = (await response.json()) as MistralResponse;
    if (!response.ok) throw new Error(`Mistral HTTP ${response.status}: ${JSON.stringify(body).slice(0, 300)}`);
    return body;
  }

  /** Arguments come as a JSON string; a broken one becomes an empty input, which parseJuniorReply then rejects. */
  private parseArguments(raw: string): ReplyInput {
    try {
      return JSON.parse(raw) as ReplyInput;
    } catch (error) {
      this.logger.warn(`Mistral sent arguments that are not JSON: ${(error as Error).message}`);
      return {};
    }
  }

  /** A text-only model: photo blocks become their captions, which already name the number, colour and view. */
  private asText(result: ResultContent): string {
    if (typeof result === 'string') return result;
    return result.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('\n');
  }

  private estimateCost(usage: MistralUsage): number {
    const cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
    return (((usage.prompt_tokens ?? 0) - cached) * RATES.input + cached * RATES.cached + (usage.completion_tokens ?? 0) * RATES.output) / 1_000_000;
  }
}
