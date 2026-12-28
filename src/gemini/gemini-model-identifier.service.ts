import { Injectable, Logger } from '@nestjs/common';

import type { Identification, IdentifyParams, SubmitInput } from '../claude/identify-task';
import type { GeminiContent, GeminiFunctionCall, GeminiPart, GeminiRequest } from './gemini.types';

import { buildIdentifyTask, buildSubmitTool, describeIdentification, IDENTIFICATION_TIMED_OUT, SUBMIT_IDENTIFICATION_TOOL } from '../claude/identify-task';
import { GOODS_TOOLS, runGoodsTool } from '../claude/junior-goods-tools';
import { AppConfigService } from '../config/app-config.service';
import { callGemini } from './gemini-api';
import { estimateGeminiCostUsd } from './gemini-usage-cost';
import { toFunctionDeclarations, toGeminiParts } from './goods-result-parts';

const MAX_STEPS = 4;

/**
 * Recognition of the bag on a client's screenshot by Gemini (owner, 2026-12-14): in the test on 43 real screenshots
 * Gemini 4 Hydrogen found as many bags as Opus (40), never named a wrong one with certainty, for half the price.
 * Same task, same stock tools and same answer format as ClaudeModelIdentifierService. Throws on any API failure:
 * the caller falls back to Claude.
 */
@Injectable()
export class GeminiModelIdentifierService {
  private readonly logger = new Logger(GeminiModelIdentifierService.name);

  constructor(private readonly appConfig: AppConfigService) {}

  async identify(params: IdentifyParams): Promise<Identification> {
    const apiKey = this.appConfig.getGeminiApiKey();
    if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
    const model = this.appConfig.getGeminiRecognitionModel();
    const images = params.clientImages.flatMap((image, index): GeminiPart[] => [{ text: `Фото від клієнтки №${index + 1}:` }, { inline_data: { mime_type: image.mediaType, data: image.data } }]);
    const contents: GeminiContent[] = [{ role: 'user', parts: [...images, ...(await toGeminiParts(params.pictureCandidates ?? [])), { text: buildIdentifyTask(params) }] }];
    const tools = [{ functionDeclarations: toFunctionDeclarations([...GOODS_TOOLS, buildSubmitTool()]) }];

    let costUsd = 0;
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const request: GeminiRequest = { contents, tools };
      const response = await callGemini({ apiKey, model, request });
      const usage = response.usageMetadata ?? {};
      costUsd += estimateGeminiCostUsd({ model, usage });
      this.logger.log(`Identifier step ${step + 1} (${model}): in ${usage.promptTokenCount ?? 0} cached ${usage.cachedContentTokenCount ?? 0} out ${(usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0)}`);
      const content = response.candidates?.[0]?.content;
      if (!content) throw new Error(`Gemini ${model} returned no content`);
      // Sent back unchanged: Gemini's function calling needs its own thought signatures on the next step.
      contents.push(content);
      const calls = content.parts.flatMap((part) => (part.functionCall ? [part.functionCall] : []));
      const submit = calls.find((call) => call.name === SUBMIT_IDENTIFICATION_TOOL);
      if (submit) {
        this.logger.log(`Identifier cost ≈ $${costUsd.toFixed(3)} (${step + 1} steps, ${model})`);
        return describeIdentification((submit.args ?? {}) as SubmitInput);
      }
      contents.push({ role: 'user', parts: await this.answerCalls({ calls, params, step }) });
    }
    return IDENTIFICATION_TIMED_OUT;
  }

  /** Function responses carry the text; the catalogue photos follow as separate parts of the same message. */
  private async answerCalls(args: { calls: GeminiFunctionCall[]; params: IdentifyParams; step: number }): Promise<GeminiPart[]> {
    const { calls, params, step } = args;
    if (calls.length === 0) return [{ text: `Відповідай викликом ${SUBMIT_IDENTIFICATION_TOOL}.` }];
    const parts: GeminiPart[] = [];
    for (const call of calls) {
      const rendered = await toGeminiParts(runGoodsTool({ name: call.name, input: call.args ?? {} }, params) ?? 'Невідомий інструмент.');
      const text = rendered.flatMap((part) => (part.text ? [part.text] : [])).join('\n');
      parts.push({ functionResponse: { name: call.name, response: { result: text } } }, ...rendered.filter((part) => part.inline_data));
    }
    if (step >= MAX_STEPS - 2) parts.push({ text: `Час вийшов: зараз же виклич ${SUBMIT_IDENTIFICATION_TOOL} з найкращою відповіддю.` });
    return parts;
  }
}
