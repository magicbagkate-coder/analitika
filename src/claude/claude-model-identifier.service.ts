import Anthropic from '@anthropic-ai/sdk';
import { Injectable, Logger } from '@nestjs/common';

import type { ClientImage } from './claude-junior-manager.service';
import type { PhotoPreviews, ProductLookup } from './junior-goods-tools';

import { AppConfigService } from '../config/app-config.service';
import { createAnthropicClient, withHardTimeout } from './anthropic-client';
import { GOODS_TOOLS, runGoodsTool } from './junior-goods-tools';
import { estimateCostUsd } from './usage-cost';

const SUBMIT_TOOL = 'submit_identification';
type SubmitInput = { found?: unknown; modelKey?: unknown; colour?: unknown; reason?: unknown };
/** Recognition must not keep the client waiting (2026-12-10: it once searched for minutes): a few steps, then the best answer. */
const MAX_STEPS = 4;

/** What recognition found: the text for Alina, and the model key the code loads the card of (`sure` = exactly one model fits). */
export type Identification = { text: string; modelKey: string; sure: boolean };

export type IdentifyParams = { question: string; transcript: string; clientImages: ClientImage[]; lookup: ProductLookup; previews: PhotoPreviews };

/**
 * Where Alina turns first when she cannot tell which bag the client means (owner, 2026-12-10: «сначала к Клоду, потом
 * к менеджеру»). The strongest model, used only for this: it searches the stock, compares photos and says the model or
 * that it is not sure — so the expensive model runs on recognition, not on every message.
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
    const messages: Anthropic.MessageParam[] = [{ role: 'user', content: [...images, { type: 'text', text: this.buildTask(params) }] }];

    let costUsd = 0;
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const response = await withHardTimeout(
        this.client.messages.create({ model: this.appConfig.getAnthropicExpertModel(), max_tokens: 2000, tools: [...GOODS_TOOLS, this.buildSubmitTool()], tool_choice: { type: 'auto' }, messages: this.markCacheable(messages) }),
        'ClaudeModelIdentifierService.identify',
      );
      this.logger.log(`Identifier step ${step + 1}: in ${response.usage.input_tokens} cached ${response.usage.cache_read_input_tokens ?? 0} written ${response.usage.cache_creation_input_tokens ?? 0} out ${response.usage.output_tokens}`);
      const calls = response.content.filter((block): block is Anthropic.ToolUseBlock => block.type === 'tool_use');
      costUsd += estimateCostUsd({ tier: 'opus', usage: response.usage });
      const submit = calls.find((call) => call.name === SUBMIT_TOOL);
      if (submit) this.logger.log(`Identifier cost ≈ $${costUsd.toFixed(3)} (${step + 1} steps)`);
      if (submit) return this.describe(submit.input as SubmitInput);
      messages.push({ role: 'assistant', content: response.content });
      messages.push(calls.length === 0
        ? { role: 'user', content: `Відповідай викликом ${SUBMIT_TOOL}.` }
        : { role: 'user', content: [...calls.map((call) => ({ type: 'tool_result' as const, tool_use_id: call.id, content: runGoodsTool(call, params) ?? 'Невідомий інструмент.' })), ...this.hurry(step)] });
    }
    return { text: 'Claude не встиг визначити модель. ДІЯ: модель не називай — спитай клієнтку назву чи ціну з допису.', modelKey: '', sure: false };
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
    return step >= MAX_STEPS - 2 ? [{ type: 'text', text: `Час вийшов: зараз же виклич ${SUBMIT_TOOL} з найкращою відповіддю.` }] : [];
  }

  private describe(input: SubmitInput): Identification {
    const reason = typeof input.reason === 'string' ? input.reason : '';
    const best = typeof input.modelKey === 'string' ? input.modelKey.trim() : '';
    // Several look-alikes: a good manager shows the likeliest one and asks — the client confirms, nobody guesses (2026-12-10).
    if (input.found !== true && best) {
      return { text: `Claude не впевнений, кандидати: ${reason} ДІЯ: модель НЕ називай і НЕ описуй. Надішли 1 фото спереду найсхожішої (номер — з картки кандидата нижче) і спитай коротко: "Ця модель? 🌸".`, modelKey: best, sure: false };
    }
    if (input.found !== true || !best) return { text: `Claude не впевнений: ${reason}`, modelKey: '', sure: false };
    const colour = typeof input.colour === 'string' ? input.colour : '';
    // Only the colour field decides: a reason saying "the price must be checked" once blocked a sure colour (2026-12-10).
    const unsure = /[;,]|уточн/i.test(colour);
    // Alina once named the colour anyway after the identifier said it was unclear (2026-12-10): the action is spelled out.
    const action = unsure ? ' ДІЯ: колір/версію НЕ називай — спитай клієнтку, який з варіантів у наявності їй до душі.' : '';
    // Photos are no longer picked here: the card below lists them per colour from the photo tags (2026-12-11).
    return { text: `Claude визначив модель: ${best}${colour ? `, колір на фото клієнтки: ${colour}` : ''}. ${reason}${action} Фото — номери з картки моделі нижче, за її кольором.`, modelKey: best, sure: true };
  }

  private buildTask(params: IdentifyParams): string {
    return [
      'Ти — експерт магазину сумок MagicBag. Менеджерка не може зрозуміти, яку сумку має на увазі клієнтка. Визнач модель з нашої наявності.',
      `Питання менеджерки: ${params.question}`,
      '1) Прочитай усе на фото клієнтки: текст рілсу, розміри ("16/9,5/23 см"), ручку, ремінець, матеріал, ціну. Розмір шукай у search_products — це найнадійніше.',
      '2) Назви в 1С короткі: бочонок, трапец, клатч, лодочка, планшет, шопер, рюкзак, кісет, ділова; карм попереду, клапан, хлястик, застібка, поцілуйчик,',
      'пряжк, ланцюг, плетіння; шкіра, замш, текстиль, пітон, глянець, ламана шкіра; чорний, шоколад, бежевий, бордо, сірий, хакі, априкот. Зроби кілька пошуків.',
      'Назва в 1С часто не збігається з виглядом: сумка-кісет зі шнурком і плетеною ручкою там може зватися "планшет" (було: Y2695 не знайшли, бо шукали "кісет"). У картці є поле "Вигляд (з фото)" — шукай і за ним, кількома синонімами одразу.',
      'На першому кроці зроби 3 різні пошуки в одному кроці (вид, фактура/колір, деталь на кшталт ручки чи шнурка), не по одному.',
      '3) Подивись view_photos у кандидатів і порівняй форму, застібку, кишені, ручки, фактуру.',
      '4) Колір на скріншоті з телефону часто темніший: шоколад і темно-коричневий виглядають ЧОРНИМИ (було: шоколадну сумку назвали чорною).',
      'Якщо в наявності є кілька темних кольорів цієї моделі (чорний, шоколад, кава, бордо) — НЕ обирай сам: у colour перелічи їх усі і напиши, що колір треба уточнити.',
      '5) Розмір/версію (звичайна чи -L, велика) визначай лише за розмірами з тексту на скріншоті. Не роби висновків з того, що в сумку "влазить А5" чи щось інше.',
      'Якщо версій кілька і розміру не видно — назви обидві і напиши, що версію треба уточнити.',
      'ШВИДКО (клієнтка чекає): за один крок зроби 1-2 пошуки і подивись фото 1-2 кандидатів одночасно, на другому кроці — submit_identification.',
      '7) Фото для клієнтки підбирати НЕ треба: система сама візьме розмічені фото її кольору. Твоє завдання — лише модель і колір.',
      'Щоб звірити, view_photos вміє фільтр: view_photos(article, colour) чи (article, view="front") — не гортай 80 фото підряд.',
      '6) Перевір УСІ схожі кандидати (той самий вид, фактура, колір), а не перший. found=true лише якщо підходить РІВНО ОДНА модель і її відрізняють видимі деталі',
      '(застібка, клапан, ручки, кишені, текст рілсу). Підходять дві чи більше — found=false, у modelKey найсхожішу, у reason перелічи всіх кандидатів і чим вони різняться',
      '(було: на одному скріншоті тричі називали різні моделі).',
      '',
      `ПЕРЕПИСКА:\n${params.transcript}`,
    ].join('\n');
  }

  private buildSubmitTool(): Anthropic.Tool {
    return {
      name: SUBMIT_TOOL,
      description: 'The identified model, or that it is not clear.',
      input_schema: {
        type: 'object',
        properties: {
          found: { type: 'boolean' },
          modelKey: { type: 'string', description: 'Model key from search_products; empty if not found.' },
          colour: { type: 'string', description: 'Variant from stock that matches the client photo, e.g. "Q6185 COFFEE".' },
          reason: { type: 'string', description: 'In Ukrainian, short: why this model, or what is missing.' },
        },
        required: ['found', 'modelKey', 'colour', 'reason'],
      },
    };
  }
}
