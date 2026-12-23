/** How the director's page is arranged: tabs in order, each a list of built-in blocks and «panel:<id>» panels in order. */
export type DashboardLayout = { tabs: Array<{ name: string; items: string[] }> };

/** The live blocks the server builds; their ids are what the director's assistant places on tabs (owner, 2026-12-16). */
export const DASHBOARD_BLOCKS: Array<{ id: string; title: string }> = [
  { id: 'sales', title: 'Лиды и продажи (с графиками выручки и конверсии смен)' },
  { id: 'margin', title: 'Продажи, себестоимость и маржа из 1С' },
  { id: 'ads', title: 'Реклама' },
  { id: 'smm', title: 'СММ — заказы и рилсмейкеры' },
  { id: 'socials', title: 'Соцсети — охваты, рилсы и посты' },
  { id: 'returns', title: 'Возвраты и обмены' },
  { id: 'money', title: 'Деньги по менеджерам' },
  { id: 'shifts', title: 'Смены — неделя по менеджерам и смены по дням' },
  { id: 'managers', title: 'Менеджеры — скорость и оценки' },
  { id: 'touches', title: 'Касания' },
  { id: 'products', title: 'Товары' },
];

export const LAYOUT_LIMITS = { tabs: 12, items: 40, name: 40 };
export const PANEL_PREFIX = 'panel:';

/** Everything on one «Главная» tab, as the page was built. */
export const DEFAULT_LAYOUT: DashboardLayout = { tabs: [{ name: 'Главная', items: DASHBOARD_BLOCKS.map((block) => block.id) }] };

const BLOCK_IDS = DASHBOARD_BLOCKS.map((block) => block.id);

/** What a model sends is checked here: the error text, or the clean layout. Blocks left out of every tab are hidden. */
export function checkLayout(params: { raw: unknown; panelIds: string[] }): string | DashboardLayout {
  const tabs = (params.raw as { tabs?: unknown } | null)?.tabs;
  if (!Array.isArray(tabs) || tabs.length < 1 || tabs.length > LAYOUT_LIMITS.tabs) return `tabs: 1 to ${LAYOUT_LIMITS.tabs} tabs`;
  const clean = tabs.map((tab: { name?: unknown; items?: unknown }) => ({
    name: typeof tab?.name === 'string' ? tab.name.trim().slice(0, LAYOUT_LIMITS.name) : '',
    items: Array.isArray(tab?.items) ? tab.items.map((item) => (typeof item === 'string' ? item.trim() : '')) : null,
  }));
  if (clean.some((tab) => !tab.name)) return 'every tab needs a name';
  if (new Set(clean.map((tab) => tab.name)).size !== clean.length) return 'tab names must differ';
  if (clean.some((tab) => tab.items === null || tab.items.length > LAYOUT_LIMITS.items)) return `items: a list of up to ${LAYOUT_LIMITS.items} block ids or "panel:<id>" per tab`;
  const known = (item: string): boolean => BLOCK_IDS.includes(item) || (item.startsWith(PANEL_PREFIX) && params.panelIds.includes(item.slice(PANEL_PREFIX.length)));
  const unknown = clean.flatMap((tab) => (tab.items ?? []).filter((item) => !known(item)));
  if (unknown.length > 0) return `unknown items: ${unknown.join(', ')}; blocks: ${BLOCK_IDS.join(', ')}; panels: ${params.panelIds.map((id) => PANEL_PREFIX + id).join(', ') || 'none'}`;
  if (clean.some((tab) => new Set(tab.items).size !== (tab.items ?? []).length)) return 'an item appears twice on one tab';
  return { tabs: clean.map((tab) => ({ name: tab.name, items: tab.items ?? [] })) };
}
