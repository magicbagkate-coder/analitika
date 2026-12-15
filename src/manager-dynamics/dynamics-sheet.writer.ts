import { Injectable } from '@nestjs/common';
import { auth, sheets, type sheets_v4 } from '@googleapis/sheets';

import type { DynamicsRow } from './manager-dynamics.types';

import { AppConfigService } from '../config/app-config.service';
import { TOUCH_STATS_SHEET_ID } from '../touch-stats/touch-stats.constants';

/** For now a tab of the owner's «Касания — эффективность» spreadsheet (2026-12-15: no new sheet to share). */
export const DYNAMICS_TAB = 'Динамика менеджеров';
const HEADER = ['Получено', 'Период', 'Отчёт', 'Менеджер', 'Показатель', 'Значение', 'Число', 'Скрин'];

/** Appends the recognised figures; the tab and its header are made on first use. */
@Injectable()
export class DynamicsSheetWriter {
  private api: sheets_v4.Sheets | null = null;

  constructor(private readonly appConfig: AppConfigService) {}

  async append(rows: DynamicsRow[]): Promise<void> {
    const api = this.client();
    const spreadsheet = await api.spreadsheets.get({ spreadsheetId: TOUCH_STATS_SHEET_ID, fields: 'sheets.properties.title' });
    if (!spreadsheet.data.sheets?.some((sheet) => sheet.properties?.title === DYNAMICS_TAB)) {
      await api.spreadsheets.batchUpdate({ spreadsheetId: TOUCH_STATS_SHEET_ID, requestBody: { requests: [{ addSheet: { properties: { title: DYNAMICS_TAB, gridProperties: { frozenRowCount: 1 } } } }] } });
      await api.spreadsheets.values.update({ spreadsheetId: TOUCH_STATS_SHEET_ID, range: `'${DYNAMICS_TAB}'!A1`, valueInputOption: 'RAW', requestBody: { values: [HEADER] } });
    }
    await api.spreadsheets.values.append({ spreadsheetId: TOUCH_STATS_SHEET_ID, range: `'${DYNAMICS_TAB}'!A1`, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS', requestBody: { values: rows } });
  }

  private client(): sheets_v4.Sheets {
    if (this.api) return this.api;
    const keyFile = this.appConfig.getGoogleKeyFile();
    if (!keyFile) throw new Error('GOOGLE_SERVICE_ACCOUNT_KEY_FILE is not set');
    this.api = sheets({ version: 'v4', auth: new auth.GoogleAuth({ keyFile, scopes: ['https://www.googleapis.com/auth/spreadsheets'] }) });
    return this.api;
  }
}
