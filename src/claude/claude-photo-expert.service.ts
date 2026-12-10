import Anthropic from '@anthropic-ai/sdk';
import { Injectable, Logger } from '@nestjs/common';

import { AppConfigService } from '../config/app-config.service';
import { createAnthropicClient, withHardTimeout } from './anthropic-client';

const EXPERT_TOOL = 'submit_photo_answer';
const MAX_PHOTOS = 12;

export type PhotoAnswer = { sure: boolean; answer: string };

/**
 * A second, stronger look at a model's photos when the agent is unsure (owner, 2026-12-10: «если сомневается —
 * пусть обратится к Клоду, и Клод сам посмотрит»). It answers only what the photos plainly show, else says it is not sure.
 */
@Injectable()
export class ClaudePhotoExpertService {
  private readonly logger = new Logger(ClaudePhotoExpertService.name);
  private readonly client: Anthropic;

  constructor(private readonly appConfig: AppConfigService) {
    this.client = createAnthropicClient(this.appConfig.getAnthropicApiKey());
  }

  async answerFromPhotos(params: { question: string; photoUrls: string[] }): Promise<PhotoAnswer> {
    if (params.photoUrls.length === 0) return { sure: false, answer: 'фото цієї моделі немає' };
    try {
      return await this.ask({ ...params, model: this.appConfig.getAnthropicExpertModel() });
    } catch (error) {
      this.logger.warn(`Photo expert failed on the expert model, trying the main one: ${(error as Error).message}`);
      return this.ask({ ...params, model: this.appConfig.getAnthropicModel() });
    }
  }

  private async ask(params: { question: string; photoUrls: string[]; model: string }): Promise<PhotoAnswer> {
    const images = params.photoUrls.slice(0, MAX_PHOTOS).flatMap((url, index): Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam> => [{ type: 'text', text: `Фото ${index + 1}:` }, { type: 'image', source: { type: 'url', url } }]);
    const response = await withHardTimeout(
      this.client.messages.create({
        model: params.model,
        max_tokens: 600,
        tools: [this.buildTool()],
        messages: [{ role: 'user', content: [...images, { type: 'text', text: this.buildQuestion(params.question) }] }],
      }),
      'ClaudePhotoExpertService.answerFromPhotos',
    );
    const call = response.content.find((block): block is Anthropic.ToolUseBlock => block.type === 'tool_use');
    const input = (call?.input ?? {}) as { sure?: unknown; answer?: unknown };
    const answer = typeof input.answer === 'string' ? input.answer.trim() : '';
    return { sure: input.sure === true && answer.length > 0, answer };
  }

  private buildQuestion(question: string): string {
    return [
      'Це фото однієї моделі сумки з магазину (можуть бути різні кольори й ракурси; інколи трапляється чужа сумка — її не враховуй).',
      `Питання клієнтки: "${question}"`,
      'Відповідай ТІЛЬКИ тим, що чітко видно на фото (наприклад, відкрита сумка зверху показує відділення). Нічого не домислюй.',
      'Розміри в сантиметрах, матеріал і "що вміститься" з фото не визначай — на таке sure=false.',
      'sure=true лише коли сумнівів немає; тоді answer — коротка відповідь українською для клієнтки. Інакше sure=false.',
      'Відповідь дай ТІЛЬКИ викликом submit_photo_answer.',
    ].join('\n');
  }

  private buildTool(): Anthropic.Tool {
    return {
      name: EXPERT_TOOL,
      description: 'Answer from the photos only.',
      input_schema: {
        type: 'object',
        properties: {
          sure: { type: 'boolean', description: 'True only if the photos plainly show the answer.' },
          answer: { type: 'string', description: 'Short answer in Ukrainian, or what is unclear.' },
        },
        required: ['sure', 'answer'],
      },
    };
  }
}
