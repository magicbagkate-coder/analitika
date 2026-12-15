import { Injectable } from '@nestjs/common';
import { auth, sheets, type sheets_v4 } from '@googleapis/sheets';

import { AppConfigService } from '../../config/app-config.service';
import { findCatalogSheet } from './sheet-catalog';

const READ_ONLY_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const CACHE_MS = 5 * 60 * 1000;
const MAX_CELL_LENGTH = 300;

export type SheetTab = { title: string; rows: number; columns: number };
export type TabValues = { values: string[][]; loadedAt: number };

/** Reads the catalogue sheets with the read-only scope, five-minute copies, cells cut to a sane length. */
@Injectable()
export class SheetReaderService {
  private api: sheets_v4.Sheets | null = null;
  private readonly cache = new Map<string, TabValues>();

  constructor(private readonly appConfig: AppConfigService) {}

  async listTabs(key: string): Promise<SheetTab[]> {
    const sheet = findCatalogSheet(key);
    if (!sheet) throw new Error(`unknown sheet "${key}"`);
    const response = await this.client().spreadsheets.get({ spreadsheetId: sheet.spreadsheetId, fields: 'sheets.properties(title,gridProperties)' });
    return (response.data.sheets ?? []).map((tab) => ({ title: tab.properties?.title ?? '', rows: tab.properties?.gridProperties?.rowCount ?? 0, columns: tab.properties?.gridProperties?.columnCount ?? 0 }));
  }

  async readTab(params: { key: string; tab: string }): Promise<TabValues> {
    const sheet = findCatalogSheet(params.key);
    if (!sheet) throw new Error(`unknown sheet "${params.key}"`);
    const cacheKey = `${params.key}|${params.tab}`;
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.loadedAt < CACHE_MS) return cached;
    const range = `'${params.tab.replace(/'/g, "''")}'`;
    const response = await this.client().spreadsheets.values.get({ spreadsheetId: sheet.spreadsheetId, range, valueRenderOption: 'FORMATTED_VALUE' });
    const values = (response.data.values ?? []).map((row) => row.map((cell) => String(cell ?? '').slice(0, MAX_CELL_LENGTH)));
    const fresh = { values: trimEmptyTail(values), loadedAt: Date.now() };
    this.cache.set(cacheKey, fresh);
    return fresh;
  }

  private client(): sheets_v4.Sheets {
    if (this.api) return this.api;
    const keyFile = this.appConfig.getGoogleKeyFile();
    if (!keyFile) throw new Error('Google access is not configured');
    this.api = sheets({ version: 'v4', auth: new auth.GoogleAuth({ keyFile, scopes: [READ_ONLY_SCOPE] }) });
    return this.api;
  }
}

/** Empty rows at the end of a tab carry nothing; they are dropped so paging counts real rows. */
function trimEmptyTail(values: string[][]): string[][] {
  let end = values.length;
  while (end > 0 && values[end - 1].every((cell) => cell.trim() === '')) end -= 1;
  return values.slice(0, end);
}
