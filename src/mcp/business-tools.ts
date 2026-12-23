import type { ToolDefinition, ToolResult } from './mcp.types';

import { ManagerMetricsService } from './manager-metrics.service';
import { SHEET_CATALOG, findCatalogSheet } from './sheets/sheet-catalog';
import { SheetReaderService } from './sheets/sheet-reader.service';

type ToolInput = { [key: string]: unknown };
const READ_ONLY = { securitySchemes: [{ type: 'oauth2', scopes: ['read'] }] };
const ANNOTATIONS = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const MAX_ROWS = 300;
const MAX_DAYS = 180;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const BUSINESS_TOOLS: ToolDefinition[] = [
  {
    name: 'list_sheets',
    description: 'The business Google Sheets this server can read (statistics, products, touches, SMM orders, shift schedule): key, title, what is inside, and the tabs with their size. Call it first, then read_sheet.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: ANNOTATIONS,
    _meta: READ_ONLY,
  },
  {
    name: 'read_sheet',
    description: `Rows of one tab of a business sheet, as text cells. Row 0 is usually the header. Up to ${MAX_ROWS} rows per call (offset/limit); "total_rows" says how many there are. A five-minute copy.`,
    inputSchema: { type: 'object', properties: { sheet: { type: 'string', enum: SHEET_CATALOG.map((sheet) => sheet.key) }, tab: { type: 'string', maxLength: 100 }, offset: { type: 'integer', minimum: 0 }, limit: { type: 'integer', minimum: 1, maximum: MAX_ROWS } }, required: ['sheet', 'tab'], additionalProperties: false },
    annotations: ANNOTATIONS,
    _meta: READ_ONLY,
  },
  {
    name: 'manager_metrics',
    description: `Manager quality from this server's database, by day or week (Tue–Mon), Kyiv time. kind=reply_speed: replies, average minutes to answer a client, 00:00-09:00 not counted (since 2026-09-21). kind=dialog_scores: dialogs scored 1–5 by the evaluator, average score, weak dialogs (score ≤ 3); source product_selection = «Вибір товару», order_created = «Замовлення створено». Dates YYYY-MM-DD, at most ${MAX_DAYS} days.`,
    inputSchema: { type: 'object', properties: { kind: { type: 'string', enum: ['reply_speed', 'dialog_scores'] }, from: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, to: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, group_by: { type: 'string', enum: ['day', 'week'] } }, required: ['kind', 'from', 'to'], additionalProperties: false },
    annotations: ANNOTATIONS,
    _meta: READ_ONLY,
  },
];

const asResult = (payload: unknown, isError = false): ToolResult => ({ content: [{ type: 'text', text: JSON.stringify(payload) }], isError });

export async function runBusinessTool(params: { name: string; input: ToolInput; sheets: SheetReaderService; managers: ManagerMetricsService }): Promise<ToolResult | null> {
  const { name, input } = params;
  if (name === 'list_sheets') return asResult({ sheets: await Promise.all(SHEET_CATALOG.map(async (sheet) => ({ key: sheet.key, title: sheet.title, about: sheet.about, tabs: await params.sheets.listTabs(sheet.key) }))) });
  if (name === 'read_sheet') return readSheet({ input, sheets: params.sheets });
  if (name === 'manager_metrics') return managerMetrics({ input, managers: params.managers });
  return null;
}

async function readSheet(params: { input: ToolInput; sheets: SheetReaderService }): Promise<ToolResult> {
  const { sheet, tab, offset, limit } = params.input;
  if (typeof sheet !== 'string' || !findCatalogSheet(sheet)) return asResult({ error: `sheet must be one of: ${SHEET_CATALOG.map((item) => item.key).join(', ')}` }, true);
  if (typeof tab !== 'string' || tab.trim() === '') return asResult({ error: 'give the tab name (list_sheets shows them)' }, true);
  const tabs = await params.sheets.listTabs(sheet);
  if (!tabs.some((item) => item.title === tab)) return asResult({ error: `no tab "${tab}" in ${sheet}; tabs: ${tabs.map((item) => item.title).join(', ')}` }, true);
  const start = typeof offset === 'number' && offset >= 0 ? Math.floor(offset) : 0;
  const count = typeof limit === 'number' && limit >= 1 ? Math.min(Math.floor(limit), MAX_ROWS) : 100;
  const data = await params.sheets.readTab({ key: sheet, tab });
  return asResult({ sheet, tab, total_rows: data.values.length, offset: start, has_more: start + count < data.values.length, loaded_at: new Date(data.loadedAt).toISOString(), rows: data.values.slice(start, start + count) });
}

async function managerMetrics(params: { input: ToolInput; managers: ManagerMetricsService }): Promise<ToolResult> {
  const { kind, from, to, group_by: groupBy } = params.input;
  if (kind !== 'reply_speed' && kind !== 'dialog_scores') return asResult({ error: 'kind must be reply_speed or dialog_scores' }, true);
  if (typeof from !== 'string' || typeof to !== 'string' || !DATE.test(from) || !DATE.test(to)) return asResult({ error: 'from and to must be YYYY-MM-DD' }, true);
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  if (!(days >= 0 && days <= MAX_DAYS)) return asResult({ error: `from must not be after to, at most ${MAX_DAYS} days` }, true);
  const group = groupBy === 'week' ? 'week' : 'day';
  return asResult({ kind, from, to, group_by: group, timezone: 'Europe/Kyiv', rows: await params.managers.read({ kind, from, to, group }) });
}
