import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { OwnerDocument, OwnerPhoto } from '../telegram/telegram-owner-bot.service';
import type { DynamicsRow, DynamicsTable } from './manager-dynamics.types';

import { AppConfigService } from '../config/app-config.service';
import { TelegramOwnerBotService } from '../telegram/telegram-owner-bot.service';
import { DynamicsSheetWriter, DYNAMICS_TAB } from './dynamics-sheet.writer';
import { recognizeDynamics, toNumber } from './dynamics-recognizer';

const IMAGE_FILE = /\.(jpe?g|png|webp)$/i;

/**
 * The owner sends the bot a screenshot of the managers' money figures (2026-12-15: «я в бот просто буду отправлять»):
 * it is kept, read by Gemini, written to the sheet in long format, and the bot answers what it wrote so she can check.
 * The same picture twice is written once.
 */
@Injectable()
export class ManagerDynamicsService implements OnModuleInit {
  private readonly logger = new Logger(ManagerDynamicsService.name);

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly ownerBot: TelegramOwnerBotService,
    private readonly sheet: DynamicsSheetWriter,
  ) {}

  onModuleInit(): void {
    this.ownerBot.onPhoto((photo) => this.accept({ fileId: photo.fileId, caption: photo.caption, mimeType: 'image/jpeg' }));
    this.ownerBot.onDocument((document) => this.acceptImageFile(document));
  }

  private async acceptImageFile(document: OwnerDocument): Promise<string | null> {
    if (!IMAGE_FILE.test(document.fileName)) return null;
    return this.accept({ fileId: document.fileId, caption: '', mimeType: /\.png$/i.test(document.fileName) ? 'image/png' : /\.webp$/i.test(document.fileName) ? 'image/webp' : 'image/jpeg' });
  }

  private async accept(params: { fileId: string; caption: string; mimeType: string }): Promise<string> {
    try {
      const image = await this.ownerBot.downloadFile(params.fileId);
      const imageId = createHash('sha256').update(image).digest('hex').slice(0, 12);
      const dir = join(this.appConfig.getBotDataDir(), 'manager-dynamics');
      mkdirSync(dir, { recursive: true });
      const seenFile = join(dir, 'seen.json');
      const seen: string[] = existsSync(seenFile) ? (JSON.parse(readFileSync(seenFile, 'utf8')) as string[]) : [];
      if (seen.includes(imageId)) return `ℹ️ Этот скрин уже внесён в «${DYNAMICS_TAB}».`;
      writeFileSync(join(dir, `${new Date().toISOString().slice(0, 10)}-${imageId}.jpg`), image);

      const apiKey = this.appConfig.getGeminiApiKey();
      if (!apiKey) return '⚠️ Скрин сохранила, но распознавание не настроено (нет ключа Gemini).';
      const table = await recognizeDynamics({ apiKey, model: this.appConfig.getGeminiRecognitionModel(), image, mimeType: params.mimeType, caption: params.caption });
      if (table.rows.length === 0) return `⚠️ Скрин сохранила, но таблицы с менеджерами на нём не нашла.${table.doubts ? ` ${table.doubts}` : ''}`;
      await this.sheet.append(this.toRows({ table, imageId }));
      writeFileSync(seenFile, JSON.stringify([...seen, imageId]));
      return this.describe(table);
    } catch (error) {
      this.logger.error(`Manager dynamics screenshot failed: ${(error as Error).message}`);
      return '⚠️ Не смогла обработать скрин. Попробуйте прислать ещё раз через минуту.';
    }
  }

  private toRows(params: { table: DynamicsTable; imageId: string }): DynamicsRow[] {
    const { table, imageId } = params;
    const receivedAt = new Date().toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv' });
    return table.rows.flatMap((row) => table.columns.map((metric, index): DynamicsRow => {
      const value = row.values[index] ?? '';
      return [receivedAt, table.period, table.title, row.manager, metric, value, toNumber(value), imageId];
    }));
  }

  private describe(table: DynamicsTable): string {
    const lines = table.rows.slice(0, 12).map((row) => `• ${row.manager}: ${table.columns.map((column, index) => `${column} ${row.values[index] ?? '—'}`).join(', ')}`);
    return [
      `✅ Внесла в «${DYNAMICS_TAB}»${table.period ? ` (период: ${table.period})` : ''}: ${table.rows.length} строк × ${table.columns.length} показателей.`,
      ...lines,
      table.doubts ? `❓ Проверьте: ${table.doubts}` : 'Если что-то прочитано неверно — напишите, поправлю.',
    ].join('\n');
  }
}
