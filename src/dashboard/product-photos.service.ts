import { Injectable, Logger } from '@nestjs/common';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { AppConfigService } from '../config/app-config.service';
import { mergePhotoIndexes, type PhotoIndexFile } from '../junior-manager/merge-photo-indexes';
import { pickProductPhoto, type PhotoTags, type ProductPhoto } from './pick-product-photo';

const RELOAD_AFTER_MS = 5 * 60 * 1000;

type PhotoBase = { photos: PhotoIndexFile; tags: PhotoTags; loadedAt: number };

/** Photos for the product tables of the director's page (owner, 2026-12-22): the same Google Drive photo base Аліна uses. */
@Injectable()
export class ProductPhotosService {
  private readonly logger = new Logger(ProductPhotosService.name);
  private base: PhotoBase | null = null;

  constructor(private readonly appConfig: AppConfigService) {}

  /** The photo of a 1С article or of a model, or null when the base has none. */
  find(params: { article: string; model?: string }): ProductPhoto | null {
    const { photos, tags } = this.load();
    return pickProductPhoto({ ...params, photos, tags });
  }

  private load(): PhotoBase {
    if (this.base && Date.now() - this.base.loadedAt < RELOAD_AFTER_MS) return this.base;
    const tags = this.read<PhotoTags>('photo_tags.json') ?? {};
    const photos = mergePhotoIndexes({
      work: this.read<PhotoIndexFile>('work_photo_index.json') ?? {},
      studio: this.read<PhotoIndexFile>('bot_photo_index.json') ?? {},
      site: this.read<PhotoIndexFile>('site_photo_index.json') ?? {},
      tags,
    });
    this.base = { photos, tags, loadedAt: Date.now() };
    return this.base;
  }

  private read<T>(file: string): T | null {
    const path = join(this.appConfig.getBotDataDir(), 'stock', file);
    if (!existsSync(path)) return null;
    try {
      return JSON.parse(readFileSync(path, 'utf8')) as T;
    } catch (error) {
      this.logger.warn(`Could not read ${file}: ${(error as Error).message}`);
      return null;
    }
  }
}
