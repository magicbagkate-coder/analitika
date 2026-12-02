import { auth, sheets, type sheets_v4 } from '@googleapis/sheets';
import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { TOUCH_STATS_SHEET_ID } from './touch-stats.constants';
import type { SheetCell } from './touch-stats-rows';

const SPREADSHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';

/** Writes the touch-statistics tables into their own spreadsheet with the service account the shift export already uses. */
@Injectable()
export class TouchStatsSheetWriter {
  private api: sheets_v4.Sheets | null = null;

  constructor(private readonly appConfig: AppConfigService) {}

  isConfigured(): boolean {
    return this.appConfig.getGoogleKeyFile() !== null;
  }

  /** Creates the tab if it is missing, then replaces every value on it; formatting stays. */
  async writeTable(params: { tab: string; rows: SheetCell[][] }): Promise<void> {
    const api = this.getApi();
    await this.ensureTab(params.tab);
    const range = `'${params.tab}'`;
    await api.spreadsheets.values.clear({ spreadsheetId: TOUCH_STATS_SHEET_ID, range });
    await api.spreadsheets.values.update({ spreadsheetId: TOUCH_STATS_SHEET_ID, range: `${range}!A1`, valueInputOption: 'RAW', requestBody: { values: params.rows } });
  }

  private async ensureTab(title: string): Promise<void> {
    const api = this.getApi();
    const spreadsheet = await api.spreadsheets.get({ spreadsheetId: TOUCH_STATS_SHEET_ID, fields: 'sheets.properties.title' });
    if (spreadsheet.data.sheets?.some((sheet) => sheet.properties?.title === title)) return;

    const requests = [{ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } }];
    await api.spreadsheets.batchUpdate({ spreadsheetId: TOUCH_STATS_SHEET_ID, requestBody: { requests } });
  }

  private getApi(): sheets_v4.Sheets {
    if (this.api) return this.api;
    const keyFile = this.appConfig.getGoogleKeyFile();
    if (!keyFile) throw new Error('GOOGLE_SERVICE_ACCOUNT_KEY_FILE is not set');
    this.api = sheets({ version: 'v4', auth: new auth.GoogleAuth({ keyFile, scopes: [SPREADSHEETS_SCOPE] }) });
    return this.api;
  }
}
