import { McpService } from './mcp.service';

const ROW = { article: 'CM6428 BLACK', model: 'CM6428', name: 'клатч', color: 'BLACK', barcodes: ['2000000629827'], price: 595, promo_price: null, stock_free: 0, stock_by_warehouse: [], stock_sale_warehouses: 0, updated_at: '2026-12-15T11:53:34+02:00' };

function build(overrides: { [key: string]: jest.Mock } = {}) {
  const bas = {
    ping: jest.fn().mockResolvedValue({ available: true, status: 200, latency_ms: 40, bas_updated_at: '2026-12-15T11:53:34+02:00' }),
    findByArticle: jest.fn().mockResolvedValue([ROW]),
    findByBarcode: jest.fn().mockResolvedValue([ROW]),
    listAll: jest.fn().mockResolvedValue({ rows: [ROW, { ...ROW, article: 'X1 RED', stock_sale_warehouses: 2 }], loadedAt: 0 }),
    status: jest.fn().mockReturnValue({ lastSuccessAt: null, fullListLoadedAt: null, fullListRows: 0 }),
    ...overrides,
  };
  const sheets = { listTabs: jest.fn().mockResolvedValue([{ title: 'октябрь', rows: 3, columns: 2 }]), readTab: jest.fn().mockResolvedValue({ values: [['Дата', 'Лиды'], ['14.12', '415'], ['15.12', '380']], loadedAt: 0 }) };
  const managers = { read: jest.fn().mockResolvedValue([{ period: '2026-12-14', manager: 'Оля', replies: 40, median_minutes: 3.5 }]) };
  return { service: new McpService(bas as never, sheets as never, managers as never, { build: jest.fn() } as never, { list: () => [] } as never), bas, sheets, managers };
}

const call = (service: McpService, name: string, args: unknown) => service.handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
const payload = (answer: Awaited<ReturnType<McpService['handleMessage']>>) => JSON.parse((answer?.result as { content: Array<{ text: string }> }).content[0].text);

describe('McpService', () => {
  it('answers initialize with the requested protocol version and the tools capability', async () => {
    const answer = await build().service.handleMessage({ jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-03-26' } });

    expect(answer?.result).toEqual(expect.objectContaining({ protocolVersion: '2025-03-26', capabilities: { tools: { listChanged: false }, resources: { listChanged: false } } }));
  });

  it('lists the data tools and the dashboard tools', async () => {
    const answer = await build().service.handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });

    expect((answer?.result as { tools: Array<{ name: string }> }).tools.map((tool) => tool.name)).toEqual(['check_bas_availability', 'find_price_stock', 'list_products', 'get_last_update', 'list_sheets', 'read_sheet', 'manager_metrics', 'get_dashboard', 'save_dashboard_panel', 'add_dashboard_rows', 'get_dashboard_layout', 'set_dashboard_layout', 'reset_dashboard_layout', 'delete_dashboard_panel']);
  });

  it('gives a notification no answer, and refuses batches', async () => {
    const { service } = build();

    expect(await service.handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull();
    expect((await service.handleMessage([{ jsonrpc: '2.0', id: 1, method: 'ping' }]))?.error?.code).toBe(-32600);
  });

  it('finds prices and stock by article, and by barcode only when it is 8-14 digits', async () => {
    const { service, bas } = build();

    expect(payload(await call(service, 'find_price_stock', { article: ' CM6428 ' })).items[0].article).toBe('CM6428 BLACK');
    expect(bas.findByArticle).toHaveBeenCalledWith('CM6428');
    expect(payload(await call(service, 'find_price_stock', { barcode: '2000000629827' })).items).toHaveLength(1);
    expect((await call(service, 'find_price_stock', { barcode: '12ab' }))?.result).toEqual(expect.objectContaining({ isError: true }));
    expect((await call(service, 'find_price_stock', {}))?.result).toEqual(expect.objectContaining({ isError: true }));
  });

  it('pages the full list and filters it', async () => {
    const { service } = build();

    expect(payload(await call(service, 'list_products', { limit: 1 }))).toEqual(expect.objectContaining({ total: 2, limit: 1, has_more: true }));
    expect(payload(await call(service, 'list_products', { in_stock_only: true })).items.map((item: { article: string }) => item.article)).toEqual(['X1 RED']);
    expect(payload(await call(service, 'list_products', { query: 'cm64' })).total).toBe(1);
  });

  it('hides why BAS failed: no address, no credentials, no stack', async () => {
    const { service } = build({ findByArticle: jest.fn().mockRejectedValue(new Error('connect ECONNREFUSED 116.204.153.91:8088 user:secret')) });
    const answer = await call(service, 'find_price_stock', { article: 'CM6428' });

    expect(JSON.stringify(answer)).toContain('not reachable right now');
    expect(JSON.stringify(answer)).not.toMatch(/116\.|secret|ECONNREFUSED/);
  });

  it('reports the last update from ping and from its own reads', async () => {
    const { service } = build({ status: jest.fn().mockReturnValue({ lastSuccessAt: new Date('2026-12-15T09:00:00Z'), fullListLoadedAt: null, fullListRows: 0 }) });

    expect(payload(await call(service, 'get_last_update', {}))).toEqual(expect.objectContaining({ bas_available: true, bas_updated_at: '2026-12-15T11:53:34+02:00', server_last_successful_read: '2026-12-15T09:00:00.000Z' }));
  });

  it('reads a catalogue sheet page by page and refuses sheets and tabs outside it', async () => {
    const { service } = build();

    expect(payload(await call(service, 'read_sheet', { sheet: 'statistics', tab: 'октябрь', limit: 2 }))).toEqual(expect.objectContaining({ total_rows: 3, has_more: true, rows: [['Дата', 'Лиды'], ['14.12', '415']] }));
    expect((await call(service, 'read_sheet', { sheet: 'secret', tab: 'x' }))?.result).toEqual(expect.objectContaining({ isError: true }));
    expect((await call(service, 'read_sheet', { sheet: 'statistics', tab: 'нема' }))?.result).toEqual(expect.objectContaining({ isError: true }));
  });

  it('gives manager metrics for a checked period only', async () => {
    const { service, managers } = build();

    expect(payload(await call(service, 'manager_metrics', { kind: 'reply_speed', from: '2026-12-08', to: '2026-12-14', group_by: 'week' })).rows[0].manager).toBe('Оля');
    expect(managers.read).toHaveBeenCalledWith({ kind: 'reply_speed', from: '2026-12-08', to: '2026-12-14', group: 'week' });
    expect((await call(service, 'manager_metrics', { kind: 'reply_speed', from: '2026-01-01', to: '2026-12-14' }))?.result).toEqual(expect.objectContaining({ isError: true }));
    expect((await call(service, 'manager_metrics', { kind: 'drop table', from: '2026-12-01', to: '2026-12-14' }))?.result).toEqual(expect.objectContaining({ isError: true }));
  });

  it('lists and reads the dashboard widget resource, refuses others', async () => {
    const { service } = build();
    const list = await service.handleMessage({ jsonrpc: '2.0', id: 3, method: 'resources/list' });
    const uri = (list?.result as { resources: Array<{ uri: string }> }).resources[0].uri;
    const read = await service.handleMessage({ jsonrpc: '2.0', id: 4, method: 'resources/read', params: { uri } });
    expect((read?.result as { contents: Array<{ mimeType: string }> }).contents[0].mimeType).toBe('text/html+skybridge');
    const other = await service.handleMessage({ jsonrpc: '2.0', id: 5, method: 'resources/read', params: { uri: 'file:///etc/passwd' } });
    expect(other?.error).toBeDefined();
  });
});
