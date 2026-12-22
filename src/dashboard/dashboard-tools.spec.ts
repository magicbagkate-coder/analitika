import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DashboardPanelsService } from './dashboard-panels.service';
import { runDashboardTool } from './dashboard-tools';

describe('dashboard tools', () => {
  let dir: string;
  let panels: DashboardPanelsService;
  const data = { build: jest.fn().mockResolvedValue({ sales: { days: [] } }) };
  const run = async (name: string, input: { [key: string]: unknown }) => {
    const result = await runDashboardTool({ name, input, data: data as never, panels });
    return { error: result?.isError, body: JSON.parse(result?.content[0].text ?? 'null') };
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'panels-'));
    panels = new DashboardPanelsService({ getBotDataDir: () => dir } as never);
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('saves a chart panel on a new tab, then upserts rows by their first cell', async () => {
    const saved = await run('save_dashboard_panel', { id: 'ads-daily', tab: 'Реклама', title: 'Расход на рекламу', chart: 'line', columns: ['Дата', 'Расход, грн'], rows: [['2026-12-13', 4000], ['2026-12-14', 5200]] });
    expect(saved.error).toBe(false);

    await run('add_dashboard_rows', { id: 'ads-daily', rows: [['2026-12-14', 5300], ['2026-12-15', 6100]] });
    expect(panels.list()[0].rows).toEqual([['2026-12-13', 4000], ['2026-12-14', 5300], ['2026-12-15', 6100]]);
  });

  it('refuses a malformed panel and rows for an unknown panel', async () => {
    expect((await run('save_dashboard_panel', { id: 'Bad Id!', tab: 'x', title: 'x', chart: 'line', columns: ['a'], rows: [] })).error).toBe(true);
    expect((await run('save_dashboard_panel', { id: 'ok', tab: 'x', title: 'x', chart: 'pie', columns: ['a'], rows: [] })).error).toBe(true);
    expect((await run('save_dashboard_panel', { id: 'ok', tab: 'x', title: 'x', chart: 'table', columns: ['a'], rows: [[{ evil: 1 }]] })).error).toBe(true);
    expect((await run('add_dashboard_rows', { id: 'nope', rows: [[1]] })).error).toBe(true);
    expect(panels.list()).toEqual([]);
  });

  it('deletes a panel and hands back the page data with get_dashboard', async () => {
    await run('save_dashboard_panel', { id: 'note', tab: 'Заметки', title: 'Итоги', chart: 'table', columns: ['Что'], rows: [['ок']] });
    expect((await run('delete_dashboard_panel', { id: 'note' })).body).toEqual({ deleted: 'note' });
    expect(panels.list()).toEqual([]);
    expect((await run('get_dashboard', {})).body).toMatchObject({ page: expect.stringContaining('/dashboard'), sales: { days: [] } });
    expect(await runDashboardTool({ name: 'find_price_stock', input: {}, data: data as never, panels })).toBeNull();
  });

  it('arranges the page: live blocks and a panel on named tabs, hidden blocks left out, then back to the start', async () => {
    await run('save_dashboard_panel', { id: 'ads-daily', tab: 'Реклама', title: 'Расход', chart: 'table', columns: ['Дата'], rows: [['2026-12-15']] });
    const layout = { tabs: [{ name: 'Главная', items: ['sales', 'money'] }, { name: 'Маркетинг', items: ['ads', 'panel:ads-daily', 'smm', 'socials'] }] };

    expect((await run('set_dashboard_layout', layout)).error).toBe(false);
    expect(panels.layout()).toEqual(layout);
    const read = await run('get_dashboard_layout', {});
    expect(read.body.layout).toEqual(layout);
    expect(read.body.panels).toEqual([{ item: 'panel:ads-daily', tab: 'Реклама', title: 'Расход' }]);

    expect((await run('reset_dashboard_layout', {})).error).toBe(false);
    expect(panels.layout().tabs).toHaveLength(1);
    expect(panels.layout().tabs[0].items).toContain('returns');
  });

  it('refuses a layout with unknown blocks, unknown panels, twin tab names or no tabs', async () => {
    expect((await run('set_dashboard_layout', { tabs: [{ name: 'А', items: ['sales', 'weather'] }] })).body.error).toContain('weather');
    expect((await run('set_dashboard_layout', { tabs: [{ name: 'А', items: ['panel:nope'] }] })).error).toBe(true);
    expect((await run('set_dashboard_layout', { tabs: [{ name: 'А', items: [] }, { name: 'А', items: [] }] })).error).toBe(true);
    expect((await run('set_dashboard_layout', { tabs: [] })).error).toBe(true);
    expect((await run('set_dashboard_layout', { tabs: [{ name: 'А', items: ['sales', 'sales'] }] })).error).toBe(true);
    expect(panels.layout().tabs[0].name).toBe('Главная');
  });
});

describe('dashboard widget for ChatGPT', () => {
  it('get_dashboard names the widget and returns the data as structuredContent', async () => {
    const { DASHBOARD_TOOLS } = await import('./dashboard-tools');
    const { WIDGET_URI, readWidget } = await import('./dashboard-widget');
    const tool = DASHBOARD_TOOLS.find((item) => item.name === 'get_dashboard');
    expect(tool?._meta).toMatchObject({ 'openai/outputTemplate': WIDGET_URI });

    const result = await runDashboardTool({ name: 'get_dashboard', input: {}, data: { build: jest.fn().mockResolvedValue({ sales: { days: [] } }) } as never, panels: { list: () => [] } as never });
    expect(result?.structuredContent).toMatchObject({ sales: { days: [] } });

    const widget = readWidget() as { contents: Array<{ uri: string; mimeType: string; text: string }> };
    expect(widget.contents[0]).toMatchObject({ uri: WIDGET_URI, mimeType: 'text/html+skybridge' });
    expect(widget.contents[0].text).toContain('window.openai');
    expect(widget.contents[0].text).not.toContain('src="/dashboard');
    expect(widget.contents[0]).toMatchObject({ _meta: { 'openai/widgetCSP': { resource_domains: expect.arrayContaining(['https://lh3.googleusercontent.com']), redirect_domains: expect.arrayContaining(['https://drive.google.com']) } } });
    expect(readWidget('ui://widget/magicbag-dashboard-v1.html')).toMatchObject({ contents: [{ uri: 'ui://widget/magicbag-dashboard-v1.html' }] });
  });

});
