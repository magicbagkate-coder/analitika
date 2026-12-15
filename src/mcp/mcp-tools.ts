import type { BasProduct, ToolDefinition, ToolResult } from './mcp.types';

import { BasReadClient } from './bas-read-client.service';
import { BUSINESS_TOOLS, runBusinessTool } from './business-tools';
import { ManagerMetricsService } from './manager-metrics.service';
import { SheetReaderService } from './sheets/sheet-reader.service';
import { BARCODE_PATTERN, DEFAULT_PAGE_SIZE, MAX_ARTICLE_LENGTH, MAX_PAGE_SIZE } from './mcp.constants';

type ToolInput = { [key: string]: unknown };

const NO_INPUT = { type: 'object', properties: {}, additionalProperties: false };
/** Every tool needs the read-only OAuth scope (ChatGPT reads this per tool). */
const READ_ONLY = { securitySchemes: [{ type: 'oauth2', scopes: ['read'] }] };
const ANNOTATIONS = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };

const BAS_TOOLS: ToolDefinition[] = [
  {
    name: 'check_bas_availability',
    description: 'Checks that BAS (1С) answers: status, latency and BAS\'s own clock (bas_updated_at is the moment BAS answered, not the time stock last changed). Read-only.',
    inputSchema: NO_INPUT,
    annotations: ANNOTATIONS,
    _meta: READ_ONLY,
  },
  {
    name: 'find_price_stock',
    description: 'Prices and stock of one model or variant by article ("CM6428" gives every colour, "CM6428 BLACK" one) or by barcode. price = retail, promo_price = the Instagram price (null when none), stock_free = pieces over ALL 1С warehouses (whether 1С subtracts reserved orders is not confirmed), stock_sale_warehouses = pieces in the four sale warehouses.',
    inputSchema: { type: 'object', properties: { article: { type: 'string', maxLength: MAX_ARTICLE_LENGTH }, barcode: { type: 'string', pattern: '^\\d{8,14}$' } }, additionalProperties: false },
    annotations: ANNOTATIONS,
    _meta: READ_ONLY,
  },
  {
    name: 'list_products',
    description: `The full product list, ${MAX_PAGE_SIZE} rows per page at most (offset/limit). A ten-minute copy of BAS. Optional: in_stock_only (only variants with pieces in a sale warehouse) and query (a word of the article or name).`,
    inputSchema: { type: 'object', properties: { offset: { type: 'integer', minimum: 0 }, limit: { type: 'integer', minimum: 1, maximum: MAX_PAGE_SIZE }, in_stock_only: { type: 'boolean' }, query: { type: 'string', maxLength: MAX_ARTICLE_LENGTH } }, additionalProperties: false },
    annotations: ANNOTATIONS,
    _meta: READ_ONLY,
  },
  {
    name: 'get_last_update',
    description: 'Freshness of the data: whether BAS answers now (bas_updated_at = the moment of its answer; BAS gives no time of the last stock change, its data are live), this server\'s last successful read, and the age and size of the ten-minute copy used by list_products.',
    inputSchema: NO_INPUT,
    annotations: ANNOTATIONS,
    _meta: READ_ONLY,
  },
];

export const MCP_TOOLS: ToolDefinition[] = [...BAS_TOOLS, ...BUSINESS_TOOLS];

const asResult = (payload: unknown, isError = false): ToolResult => ({ content: [{ type: 'text', text: JSON.stringify(payload) }], isError });
const failure = (message: string): ToolResult => asResult({ error: message }, true);

/** Runs one tool; every failure becomes a plain message, never a stack, an address or a credential. */
export async function runTool(params: { name: string; input: ToolInput; bas: BasReadClient; sheets: SheetReaderService; managers: ManagerMetricsService }): Promise<ToolResult> {
  const { name, input, bas } = params;
  try {
    const business = await runBusinessTool({ name, input, sheets: params.sheets, managers: params.managers });
    if (business) return business;
    if (name === 'check_bas_availability') return asResult(await bas.ping());
    if (name === 'find_price_stock') return await findPriceStock({ input, bas });
    if (name === 'list_products') return await listProducts({ input, bas });
    if (name === 'get_last_update') return await getLastUpdate(bas);
    return failure(`Unknown tool "${name}"`);
  } catch {
    return failure('The data source is not reachable right now, try again later');
  }
}

async function findPriceStock(params: { input: ToolInput; bas: BasReadClient }): Promise<ToolResult> {
  const { article, barcode } = params.input;
  if (typeof barcode === 'string' && barcode !== '') {
    if (!BARCODE_PATTERN.test(barcode)) return failure('barcode must be 8 to 14 digits');
    return asResult({ items: await params.bas.findByBarcode(barcode) });
  }
  if (typeof article !== 'string' || article.trim() === '' || article.length > MAX_ARTICLE_LENGTH) return failure(`give an article (up to ${MAX_ARTICLE_LENGTH} characters) or a barcode`);
  return asResult({ items: await params.bas.findByArticle(article.trim()) });
}

async function listProducts(params: { input: ToolInput; bas: BasReadClient }): Promise<ToolResult> {
  const { input } = params;
  const offset = typeof input.offset === 'number' && input.offset >= 0 ? Math.floor(input.offset) : 0;
  const limit = typeof input.limit === 'number' && input.limit >= 1 ? Math.min(Math.floor(input.limit), MAX_PAGE_SIZE) : DEFAULT_PAGE_SIZE;
  const word = typeof input.query === 'string' ? input.query.trim().toLowerCase().slice(0, MAX_ARTICLE_LENGTH) : '';
  const list = await params.bas.listAll();
  const matching = list.rows.filter((row) => matches({ row, word, inStockOnly: input.in_stock_only === true }));
  return asResult({ total: matching.length, offset, limit, has_more: offset + limit < matching.length, source_loaded_at: new Date(list.loadedAt).toISOString(), items: matching.slice(offset, offset + limit) });
}

function matches(params: { row: BasProduct; word: string; inStockOnly: boolean }): boolean {
  const { row, word, inStockOnly } = params;
  if (inStockOnly && row.stock_sale_warehouses <= 0) return false;
  return word === '' || `${row.article} ${row.name}`.toLowerCase().includes(word);
}

async function getLastUpdate(bas: BasReadClient): Promise<ToolResult> {
  const ping = await bas.ping();
  const seen = bas.status();
  return asResult({
    bas_available: ping.available,
    bas_updated_at: ping.bas_updated_at,
    server_last_successful_read: seen.lastSuccessAt?.toISOString() ?? null,
    full_list_loaded_at: seen.fullListLoadedAt?.toISOString() ?? null,
    full_list_age_seconds: seen.fullListLoadedAt ? Math.round((Date.now() - seen.fullListLoadedAt.getTime()) / 1000) : null,
    full_list_rows: seen.fullListRows,
  });
}
