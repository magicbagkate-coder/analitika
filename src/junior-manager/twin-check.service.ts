import { Injectable, Logger } from '@nestjs/common';

import type { ClientImage } from '../claude/claude-junior-manager.service';
import type { Identification } from '../claude/identify-task';
import type { ResultBlocks } from '../claude/junior-goods-tools';
import type { GeminiPart } from '../gemini/gemini.types';
import type { Product } from './shop-data.types';

import { describeIdentification } from '../claude/identify-task';
import { AppConfigService } from '../config/app-config.service';
import { callGemini } from '../gemini/gemini-api';
import { estimateGeminiCostUsd } from '../gemini/gemini-usage-cost';
import { toGeminiParts } from '../gemini/goods-result-parts';
import { readModelTwins } from './model-twins';
import { ShopKnowledgeService } from './shop-knowledge.service';

const VIEWS = ['front', 'side', 'back', 'on_model'];
const PHOTOS_PER_MODEL = 3;
/** C1166B has two twins, C0835B and C1025-B: compared with the closest one only, the mistake would stay. */
const MAX_TWINS = 2;
const LETTERS = ['А', 'Б', 'В'];
const LATIN_TO_CYRILLIC = new Map([['A', 'А'], ['B', 'В']]);
const TASK = [
  'Клієнтка показала одну з дуже схожих сумок. Порівняй КОНСТРУКЦІЮ її сумки з кожною моделлю нижче: форму верху (пряма чи заокруглена лінія, скільки секцій видно), краї та кути, боковини, шви (чи є вертикальний посередині), де кріпляться кільця, кишені, блискавки, логотип. Колір, блиск і фон не враховуй.',
  'Спершу коротко назви 2-3 ознаки, видимі на фото клієнтки, і на якій моделі вони такі самі. Останній рядок — лише одне слово: літера моделі (А, Б, В) або НЕЯСНО.',
].join(' ');

/** The position of the chosen model, -1 when it is unclear; the letter may come back Latin or marked bold. */
export function readTwinVerdict(answer: string): number {
  const last = (answer.trim().split('\n').pop() ?? '').replace(/[^A-ZА-ЯІ]/gi, '').toUpperCase();
  return LETTERS.indexOf(LATIN_TO_CYRILLIC.get(last) ?? last);
}

/**
 * A second look at a bag that has a near-identical twin in stock (2026-12-28: C1025-B was called C1166B with full certainty, and a
 * note about the difference did not help). Shown only these bags, the model tells them apart; when it cannot, Alina asks the client.
 */
@Injectable()
export class TwinCheckService {
  private readonly logger = new Logger(TwinCheckService.name);

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly knowledge: ShopKnowledgeService,
  ) {}

  async confirm(params: { found: Identification; clientImages: ClientImage[] }): Promise<Identification> {
    const { found, clientImages } = params;
    const apiKey = this.appConfig.getGeminiApiKey();
    const named = found.sure ? this.knowledge.findProduct(found.modelKey) : null;
    const twins = named ? this.twinsInStock(named) : [];
    if (!apiKey || !named || twins.length === 0) return found;
    const bags = [named, ...twins];
    const keys = bags.map((bag) => bag.key).join(', ');
    try {
      const chosen = bags[readTwinVerdict(await this.compare({ apiKey, clientImages, bags }))];
      this.logger.log(`Twin check ${keys}: ${chosen?.key ?? 'unclear'}`);
      if (chosen === named) return found;
      if (chosen) return describeIdentification({ found: true, modelKey: chosen.key, colour: this.sameColours(chosen, found.text), reason: `Дуже схожа на ${named.key}, але конструкція саме ${chosen.key}.` });
    } catch (error) {
      this.logger.warn(`Twin check failed, the client is asked instead: ${(error as Error).message}`);
    }
    return describeIdentification({ found: false, modelKey: named.key, reason: `${keys} майже однакові, на фото їх не розрізнити.` });
  }

  private twinsInStock(named: Product): Product[] {
    const twins = (readModelTwins(this.appConfig.getBotDataDir())[named.key] ?? []).map((item) => this.knowledge.findProduct(item.twin));
    return twins.filter((product): product is Product => product !== null && product.colours.length > 0 && product.photoIds.length > 0).slice(0, MAX_TWINS);
  }

  private async compare(params: { apiKey: string; clientImages: ClientImage[]; bags: Product[] }): Promise<string> {
    const model = this.appConfig.getGeminiRecognitionModel();
    const client = params.clientImages.map((image) => ({ inline_data: { mime_type: image.mediaType, data: image.data } }));
    const photos = await Promise.all(params.bags.map(async (bag, index) => [{ text: `Модель ${LETTERS[index]}:` }, ...(await toGeminiParts(this.photosOf(bag)))]));
    const parts: GeminiPart[] = [{ text: 'Фото клієнтки:' }, ...client, ...photos.flat(), { text: TASK }];
    const response = await callGemini({ apiKey: params.apiKey, model, request: { contents: [{ role: 'user', parts }] } });
    this.logger.log(`Twin check cost ≈ $${estimateGeminiCostUsd({ model, usage: response.usageMetadata ?? {} }).toFixed(3)}`);
    return (response.candidates?.[0]?.content?.parts ?? []).flatMap((part) => (part.text ? [part.text] : [])).join('');
  }

  private photosOf(product: Product): ResultBlocks {
    const byView = VIEWS.flatMap((view) => product.photoIds.filter((_, index) => product.photoTags?.[index]?.view === view && product.photoTags[index]?.sameModel !== 'no').slice(0, 1));
    const chosen = byView.length > 0 ? byView : product.photoIds;
    return chosen.slice(0, PHOTOS_PER_MODEL).map((id) => ({ type: 'image', source: { type: 'url', url: this.knowledge.expertPhotoUrl(id) } }));
  }

  /** «C1166B COFFEE» on the photo becomes «C1025B COFFEE»: the same colour words among the twin's variants. */
  private sameColours(twin: Product, text: string): string {
    const words = text.toUpperCase().split(/[\s,;().]+/);
    return twin.colours.filter((colour) => words.includes(colour.variant.toUpperCase().split(/\s+/).pop() ?? '')).map((colour) => colour.variant).join(', ');
  }
}
