import type { ToolDefinition, ToolResult } from '../mcp/mcp.types';

import { DashboardDataService } from './dashboard-data.service';
import { checkLayout, DASHBOARD_BLOCKS, LAYOUT_LIMITS, PANEL_PREFIX } from './dashboard-layout';
import { checkPanel, checkRows, DashboardPanelsService, PANEL_LIMITS } from './dashboard-panels.service';
import { WIDGET_TOOL_META } from './dashboard-widget';

type ToolInput = { [key: string]: unknown };
// The connector's one OAuth scope covers these too: they write only the dashboard's own panels, never 1С or the sheets.
const AUTH = { securitySchemes: [{ type: 'oauth2', scopes: ['read'] }] };
const READS = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const WRITES = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const CELLS = { type: 'array', items: { type: 'array', items: { type: ['string', 'number'] } } };
const PAGE = 'https://trendmagic.duckdns.org/dashboard';
const PREFIX_EXAMPLE = `${PANEL_PREFIX}ads-daily`;

export const DASHBOARD_TOOLS: ToolDefinition[] = [
  {
    name: 'get_dashboard',
    description: `Everything the director's page ${PAGE} shows, as data: sales (by source and by day), 1С money (revenue, returns, purchase cost from the last receipt invoice, margin; by warehouse and by day; "instagram_days" = the INSTAGRAM warehouse alone, as the page charts it; "instagram_pace" in the money and in sales = the month so far, the same days before, and the forecast for the whole month at the same pace (working days and weekends averaged apart)), money per manager (latest screenshot), manager speed and scores, bot touches by week, products (top of the month, top of the day, ending, lying) from 1С sales and stock of the four sale warehouses (INSTAGRAM, Одесса, Galantyle_Сумки, Раса), arrival = latest 1С receipt invoice, Instagram 1/2 and Facebook 1/2 stats by Meta day (reach, views, interactions, comments, new followers), refusals / returns / exchanges from the service manager (share of orders, reasons, models, managers), and every panel added with save_dashboard_panel. Periods: "month" = from the 1st to the last finished day, "previous_month" = the same days of the month before, "day" = the last finished day, "previous_day" = the day before it; in sales also "shift_1" and "shift_2" = the first and the second shift of that day ("previous_shift_1/2" = the same shifts of the day before; the sheet counts the day on its own, so it is not the sum of the shifts); the exact dates are in each block's "windows" (a source filled late ends earlier). Product rows carry "photo_link" (the full photo, opens without sign-in; "colour": same / other = another colour of the model / unknown): when you name a product, show its article as a link to it. In ChatGPT the dashboard is shown to the user as a widget, so do not redraw it; answer questions about it. Takes up to ~20 s the first time.`,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: READS,
    _meta: { ...AUTH, ...WIDGET_TOOL_META },
  },
  {
    name: 'save_dashboard_panel',
    description: `Add a panel to the director's page (${PAGE}) or replace the panel with the same id: a table or a line/bar chart on a tab (a new tab name makes a new tab). For charts the first column is the x axis (dates as YYYY-MM-DD), other columns are numeric series. Use it for data the server does not have, e.g. ad spend the director gives you. Up to ${PANEL_LIMITS.panels} panels, ${PANEL_LIMITS.columns} columns, ${PANEL_LIMITS.rows} rows.`,
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,39}$', description: 'stable id, e.g. "ads-daily"' },
        tab: { type: 'string', maxLength: 40, description: 'tab of the page, e.g. «Реклама»' },
        title: { type: 'string', maxLength: 120 },
        chart: { type: 'string', enum: ['table', 'line', 'bar'] },
        columns: { type: 'array', items: { type: 'string', maxLength: 60 }, minItems: 1, maxItems: PANEL_LIMITS.columns },
        rows: CELLS,
        note: { type: 'string', maxLength: PANEL_LIMITS.note, description: 'where the figures come from' },
      },
      required: ['id', 'tab', 'title', 'chart', 'columns', 'rows'],
      additionalProperties: false,
    },
    annotations: WRITES,
    _meta: AUTH,
  },
  {
    name: 'add_dashboard_rows',
    description: 'Add rows to a panel made with save_dashboard_panel, e.g. today\'s ad spend. A row whose first cell (date, campaign) is already there replaces that row.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', maxLength: 40 }, rows: CELLS }, required: ['id', 'rows'], additionalProperties: false },
    annotations: WRITES,
    _meta: AUTH,
  },
  {
    name: 'get_dashboard_layout',
    description: 'How the director\'s page is arranged right now: the tabs in order and what each shows, the list of live built-in blocks (id and title) and the panels added with save_dashboard_panel. Fast; call it before set_dashboard_layout.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: READS,
    _meta: AUTH,
  },
  {
    name: 'set_dashboard_layout',
    description: `Arrange the director's page (${PAGE}): the whole list of tabs in the order of their buttons, each with what it shows, top to bottom. An item is a live built-in block id (${DASHBOARD_BLOCKS.map((block) => `${block.id} = «${block.title}»`).join(', ')}) or "${PREFIX_EXAMPLE}" for a panel made with save_dashboard_panel. The built-in blocks stay live (their figures update themselves) wherever they are put. A block left out of every tab is hidden (put it back any time); renaming or removing a tab is just sending the new list. A panel not placed anywhere shows at the end of the tab named in its own "tab". Up to ${LAYOUT_LIMITS.tabs} tabs, ${LAYOUT_LIMITS.items} items per tab. Example: {"tabs":[{"name":"Главная","items":["sales","money"]},{"name":"Маркетинг","items":["ads","smm","socials"]},{"name":"Отдел продаж","items":["shifts","managers","returns","touches"]},{"name":"Товары","items":["products"]}]}`,
    inputSchema: {
      type: 'object',
      properties: {
        tabs: {
          type: 'array',
          minItems: 1,
          maxItems: LAYOUT_LIMITS.tabs,
          items: { type: 'object', properties: { name: { type: 'string', maxLength: LAYOUT_LIMITS.name }, items: { type: 'array', items: { type: 'string', maxLength: 50 }, maxItems: LAYOUT_LIMITS.items } }, required: ['name', 'items'], additionalProperties: false },
        },
      },
      required: ['tabs'],
      additionalProperties: false,
    },
    annotations: WRITES,
    _meta: AUTH,
  },
  {
    name: 'reset_dashboard_layout',
    description: 'Put the director\'s page back as it was built: every live block on one «Главная» tab (panels keep their own tabs). Use when the director asks to undo the arrangement.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: WRITES,
    _meta: AUTH,
  },
  {
    name: 'delete_dashboard_panel',
    description: 'Remove a panel added with save_dashboard_panel (the built-in blocks cannot be removed).',
    inputSchema: { type: 'object', properties: { id: { type: 'string', maxLength: 40 } }, required: ['id'], additionalProperties: false },
    annotations: { ...WRITES, destructiveHint: true },
    _meta: AUTH,
  },
];

const asResult = (payload: unknown, isError = false): ToolResult => ({ content: [{ type: 'text', text: JSON.stringify(payload) }], isError });
const outcome = (saved: unknown): ToolResult => (typeof saved === 'string' ? asResult({ error: saved }, true) : asResult({ saved, page: PAGE }));

/** Runs a dashboard tool, or returns null when the name is not one of them. */
export async function runDashboardTool(params: { name: string; input: ToolInput; data: DashboardDataService; panels: DashboardPanelsService }): Promise<ToolResult | null> {
  const { name, input, panels } = params;
  if (name === 'get_dashboard') {
    const dashboard = { page: PAGE, ...(await params.data.build()) };
    return { ...asResult(dashboard), structuredContent: dashboard };
  }
  if (name === 'save_dashboard_panel') {
    const panel = checkPanel(input);
    return outcome(typeof panel === 'string' ? panel : panels.save(panel));
  }
  if (name === 'add_dashboard_rows') {
    const panel = panels.list().find((item) => item.id === input.id);
    if (!panel) return asResult({ error: `no panel "${String(input.id)}"; panels: ${panels.list().map((item) => item.id).join(', ') || 'none yet'}` }, true);
    const rows = checkRows({ rows: input.rows, width: panel.columns.length });
    return outcome(typeof rows === 'string' ? rows : panels.addRows({ id: panel.id, rows }));
  }
  if (name === 'get_dashboard_layout') return asResult({ page: PAGE, layout: panels.layout(), blocks: DASHBOARD_BLOCKS, panels: panels.list().map((panel) => ({ item: PANEL_PREFIX + panel.id, tab: panel.tab, title: panel.title })) });
  if (name === 'set_dashboard_layout') {
    const layout = checkLayout({ raw: input, panelIds: panels.list().map((panel) => panel.id) });
    return typeof layout === 'string' ? asResult({ error: layout }, true) : asResult({ saved: panels.saveLayout(layout), page: PAGE });
  }
  if (name === 'reset_dashboard_layout') return asResult({ saved: panels.resetLayout(), page: PAGE });
  if (name === 'delete_dashboard_panel') return panels.remove(String(input.id)) ? asResult({ deleted: input.id }) : asResult({ error: `no panel "${String(input.id)}"` }, true);
  return null;
}
