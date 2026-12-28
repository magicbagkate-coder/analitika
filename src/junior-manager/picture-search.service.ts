import { Injectable, Logger } from '@nestjs/common';
import { existsSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import type { ClientImage } from '../claude/claude-junior-manager.service';
import type { PhotoSource, ResultBlocks } from '../claude/junior-goods-tools';
import type { ModelTwins } from './model-twins';
import type { PhotoMatch } from './photo-vectors';

import { AppConfigService } from '../config/app-config.service';
import { embedImage } from '../gemini/gemini-embedding';
import { readModelTwins } from './model-twins';
import { findLookalikes, packVector, parseVectors } from './photo-vectors';
import { ShopKnowledgeService } from './shop-knowledge.service';

const VECTORS_FILE = 'photo_vectors.jsonl';
const CATALOGUE_LIMIT = 10;
const ARRIVAL_LIMIT = 4;

/**
 * Finds bags by the picture itself, not by words (owner, 2026-12-28: a reel of an open M1476 was not recognised though its open photo
 * was in the base, because its description came from closed photos). The studio, office and arrival photos are all compared.
 * It only suggests: the recognising model still compares the bags itself, and without suggestions it works as before.
 */
@Injectable()
export class PictureSearchService {
  private readonly logger = new Logger(PictureSearchService.name);
  private vectors = new Map<string, Int8Array>();
  private loadedVersion = 0;
  private twins: ModelTwins = {};

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly knowledge: ShopKnowledgeService,
  ) {}

  /** The most similar bags in stock, each with its closest photo, ready to be put into the recognition request. */
  async findCandidates(clientImages: ClientImage[]): Promise<ResultBlocks> {
    const apiKey = this.appConfig.getGeminiApiKey();
    if (!apiKey || clientImages.length === 0) return [];
    try {
      this.refreshVectors();
      if (this.vectors.size === 0) return [];
      const clientVectors = await Promise.all(clientImages.map(async (image) => packVector(await embedImage({ apiKey, mediaType: image.mediaType, data: image.data }))));
      const matches = findLookalikes({ clientVectors, vectors: this.vectors, products: this.knowledge.getData().products, catalogueLimit: CATALOGUE_LIMIT, arrivalLimit: ARRIVAL_LIMIT });
      this.logger.log(`Picture search: ${matches.map((match) => `${match.product.key} ${match.score.toFixed(2)}`).join(', ')}`);
      return matches.flatMap((match, index) => this.toBlocks(match, index + 1));
    } catch (error) {
      this.logger.warn(`Picture search failed, recognition goes on by words: ${(error as Error).message}`);
      return [];
    }
  }

  private refreshVectors(): void {
    const stockDir = join(this.appConfig.getBotDataDir(), 'stock');
    this.twins = readModelTwins(this.appConfig.getBotDataDir());
    const path = join(stockDir, VECTORS_FILE);
    if (!existsSync(path)) return;
    const version = statSync(path).mtimeMs;
    if (version === this.loadedVersion) return;
    this.vectors = parseVectors(readFileSync(path, 'utf8'));
    this.loadedVersion = version;
    this.logger.log(`Photo vectors loaded: ${this.vectors.size}`);
  }

  private toBlocks(match: PhotoMatch, position: number): ResultBlocks {
    const source = this.sourceOf(match);
    if (!source) return [];
    const { key, names, size, colours } = match.product;
    const origin = match.arrivalFile ? ', фото з приходу (на ньому можуть бути інші кольори)' : '';
    const text = `Схожа за картинкою №${position}: модель ${key}${names[0] ? ` (${names[0]})` : ''}, розмір ${size ?? 'невідомий'}, в наявності: ${colours.map((colour) => colour.variant).join(', ')}${origin}:`;
    const twins = (this.twins[key] ?? []).map((item) => ({ type: 'text' as const, text: item.note }));
    return [{ type: 'text', text }, { type: 'image', source }, ...twins];
  }

  private sourceOf(match: PhotoMatch): PhotoSource | null {
    if (!match.arrivalFile) return { type: 'url', url: this.knowledge.previewUrl(match.photoId) };
    const bytes = this.knowledge.readArrivalPhoto(match.arrivalFile);
    return bytes ? { type: 'base64', media_type: 'image/jpeg', data: bytes.toString('base64') } : null;
  }
}
