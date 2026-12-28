import Anthropic from '@anthropic-ai/sdk';
import { Injectable, Logger } from '@nestjs/common';

import type { Identification, IdentifyParams, SubmitInput } from './identify-task';

import { AppConfigService } from '../config/app-config.service';
import { createAnthropicClient, withHardTimeout } from './anthropic-client';
import { buildIdentifyTask, buildSubmitTool, describeIdentification, IDENTIFICATION_TIMED_OUT, SUBMIT_IDENTIFICATION_TOOL } from './identify-task';
import { GOODS_TOOLS, runGoodsTool } from './junior-goods-tools';
import { estimateCostUsd } from './usage-cost';

/** Recognition must not keep the client waiting (2026-12-10: it once searched for minutes): a few steps, then the best answer. */
const MAX_STEPS = 4;

/**
 * Where Alina turns first when she cannot tell which bag the client means (owner, 2026-12-10: «сначала к Клоду, потом
 * к менеджеру»). The strongest model, used only for this: it searches the stock, compares photos and says the model or
 * that it is not sure — so the expensive model runs on recognition, not on every message. Since 2026-12-14 it is also
 * the fallback when Gemini recognition fails (see ModelRecognitionService).
 */
@Injectable()
export class ClaudeModelIdentifierService {
  private readonly logger = new Logger(ClaudeModelIdentifierService.name);
  private readonly client: Anthropic;

  constructor(private readonly appConfig: AppConfigService) {
    this.client = createAnthropicClient(this.appConfig.getAnthropicApiKey());
  }

  async identify(params: IdentifyParams): Promise<Identification> {
    const images = params.clientImages.flatMap((image, index): Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam> => [
      { type: 'text', text: `Фото від клієнтки №${index + 1}:` },
      { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } },
    ]);
    const messages: Anthropic.MessageParam[] = [{ role: 'user', content: [...images, ...(params.pictureCandidates ?? []), { type: 'text', text: buildIdentifyTask(params) }] }];

    let costUsd = 0;
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const response = await withHardTimeout(
        this.client.messages.create({ model: this.appConfig.getAnthropicExpertModel(), max_tokens: 2000, tools: [...GOODS_TOOLS, buildSubmitTool()], tool_choice: { type: 'auto' }, messages: this.markCacheable(messages) }),
        'ClaudeModelIdentifierService.identify',
      );
      this.logger.log(`Identifier step ${step + 1}: in ${response.usage.input_tokens} cached ${response.usage.cache_read_input_tokens ?? 0} written ${response.usage.cache_creation_input_tokens ?? 0} out ${response.usage.output_tokens}`);
      const calls = response.content.filter((block): block is Anthropic.ToolUseBlock => block.type === 'tool_use');
      costUsd += estimateCostUsd({ tier: 'opus', usage: response.usage });
      const submit = calls.find((call) => call.name === SUBMIT_IDENTIFICATION_TOOL);
      if (submit) this.logger.log(`Identifier cost ≈ $${costUsd.toFixed(3)} (${step + 1} steps)`);
      if (submit) return describeIdentification(submit.input as SubmitInput);
      messages.push({ role: 'assistant', content: response.content });
      messages.push(calls.length === 0
        ? { role: 'user', content: `Відповідай викликом ${SUBMIT_IDENTIFICATION_TOOL}.` }
        : { role: 'user', content: [...calls.map((call) => ({ type: 'tool_result' as const, tool_use_id: call.id, content: runGoodsTool(call, params) ?? 'Невідомий інструмент.' })), ...this.hurry(step)] });
    }
    return IDENTIFICATION_TIMED_OUT;
  }

  /** Every step re-sends all the earlier ones (3k → 15k tokens): a cache mark on the last block lets the next step read them at a fraction of the price. */
  private markCacheable(messages: Anthropic.MessageParam[]): Anthropic.MessageParam[] {
    const last = messages[messages.length - 1];
    const blocks: Anthropic.ContentBlockParam[] = typeof last.content === 'string' ? [{ type: 'text', text: last.content }] : last.content;
    const marked = blocks.map((block, index) => (index === blocks.length - 1 ? { ...block, cache_control: { type: 'ephemeral' as const } } : block));
    return [...messages.slice(0, -1), { ...last, content: marked }];
  }

  /** Near the step limit the model is told to answer now, so recognition never runs out empty. */
  private hurry(step: number): Anthropic.TextBlockParam[] {
    return step >= MAX_STEPS - 2 ? [{ type: 'text', text: `Час вийшов: зараз же виклич ${SUBMIT_IDENTIFICATION_TOOL} з найкращою відповіддю.` }] : [];
  }
}
