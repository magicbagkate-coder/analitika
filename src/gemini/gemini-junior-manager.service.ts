import { Injectable, Logger } from '@nestjs/common';

import type { ReplyToClientParams } from '../claude/claude-junior-manager.service';
import type { JuniorReply, ReplyInput } from '../claude/junior-reply-shared';
import type { GeminiContent, GeminiPart } from './gemini.types';

import { runJuniorTool } from '../claude/claude-junior-manager.service';
import { GOODS_TOOLS } from '../claude/junior-goods-tools';
import { buildJuniorInstructions, buildPlaybookBlock } from '../claude/junior-manager-prompt';
import { buildJuniorReplyTools, buildTurnTask, parseJuniorReply, REPLY_TOOL } from '../claude/junior-reply-shared';
import { AppConfigService } from '../config/app-config.service';
import { callGemini } from './gemini-api';
import { buildReplyStructureGuide } from './reply-structure-guide';
import { estimateGeminiCostUsd } from './gemini-usage-cost';
import { toFunctionDeclarations, toGeminiParts } from './goods-result-parts';

const MAX_STEPS = 8;

/**
 * Alina's replies written by Gemini (owner, 2026-12-14): in the blind test on 23 real situations the owner ranked
 * Gemini Flash-Lite above the Claude model Alina used, at a fraction of the price. Same rules, examples, stock tools
 * and reply format as ClaudeJuniorManagerService, plus a step-by-step guide to the reply's structure. Throws on any
 * API failure: JuniorReplyService then lets Claude answer.
 */
@Injectable()
export class GeminiJuniorManagerService {
  private readonly logger = new Logger(GeminiJuniorManagerService.name);

  constructor(private readonly appConfig: AppConfigService) {}

  async replyToClient(params: ReplyToClientParams): Promise<JuniorReply> {
    const apiKey = this.appConfig.getGeminiApiKey();
    if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
    const model = this.appConfig.getGeminiReplyModel();
    // As on Claude: once the screenshot is recognised, the recognition text replaces the picture.
    const images = (params.identification ? [] : params.clientImages).flatMap((image, index): GeminiPart[] => [
      { text: `Фото від клієнтки №${index + 1} (з її останніх повідомлень):` },
      { inline_data: { mime_type: image.mediaType, data: image.data } },
    ]);
    const experience = buildPlaybookBlock(params.playbooks);
    const contents: GeminiContent[] = [{ role: 'user', parts: [...(experience ? [{ text: experience }] : []), ...images, { text: buildTurnTask(params) }] }];
    const systemInstruction = { parts: [{ text: buildJuniorInstructions() }, { text: buildReplyStructureGuide() }] };
    const tools = [{ functionDeclarations: toFunctionDeclarations([...GOODS_TOOLS, ...buildJuniorReplyTools()]) }];

    let costUsd = 0;
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const response = await callGemini({ apiKey, model, request: { systemInstruction, contents, tools, toolConfig: { functionCallingConfig: { mode: 'ANY' } } } });
      const usage = response.usageMetadata ?? {};
      costUsd += estimateGeminiCostUsd({ model, usage });
      const content = response.candidates?.[0]?.content;
      if (!content) throw new Error(`Gemini ${model} returned no content`);
      contents.push(content); // unchanged: the next step needs Gemini's own thought signatures
      const calls = content.parts.flatMap((part) => (part.functionCall ? [part.functionCall] : []));
      calls.forEach((call) => this.logger.log(`Alina tool ${call.name}: ${JSON.stringify(call.args ?? {}).slice(0, 300)}`));
      const reply = calls.find((call) => call.name === REPLY_TOOL);
      if (reply) {
        this.logger.log(`Alina turn cost ≈ $${costUsd.toFixed(4)} (${step + 1} steps, ${model}, without the recognition)`);
        return parseJuniorReply((reply.args ?? {}) as ReplyInput);
      }
      if (calls.length === 0) throw new Error(`Gemini ${model} gave no tool call`);
      const parts: GeminiPart[] = [];
      for (const call of calls) {
        const rendered = await toGeminiParts(await runJuniorTool({ name: call.name, input: call.args ?? {}, turn: params }));
        const text = rendered.flatMap((part) => (part.text ? [part.text] : [])).join('\n');
        parts.push({ functionResponse: { name: call.name, response: { result: text } } }, ...rendered.filter((part) => part.inline_data));
      }
      contents.push({ role: 'user', parts });
    }
    throw new Error('Junior manager did not reply within the step limit');
  }
}
