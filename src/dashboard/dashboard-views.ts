/** The pages under /dashboard: the director's own, and parts of it the owner shares with others (2026-12-23). */
export type DashboardView = 'director' | 'goods' | 'sales' | 'marketing';
/** Every page has its own password and its own cookie, so what opens one opens no other; only the director's opens them all. */
type ViewSettings = { title: string; path: string; cookieName: string };

export const DASHBOARD_VIEWS: { director: ViewSettings; goods: ViewSettings; sales: ViewSettings; marketing: ViewSettings } = {
  director: { title: 'MagicBag — дашборд директора', path: '/dashboard', cookieName: 'mb_dash' },
  goods: { title: 'MagicBag — товар', path: '/dashboard/goods', cookieName: 'mb_goods' },
  sales: { title: 'MagicBag — отдел продаж', path: '/dashboard/sales', cookieName: 'mb_sales' },
  marketing: { title: 'MagicBag — маркетинг', path: '/dashboard/marketing', cookieName: 'mb_marketing' },
};

/** The view named in a login form; anything unknown is the director's page, which asks for the strictest password. */
export function parseView(raw: unknown): DashboardView {
  if (raw === 'goods' || raw === 'sales' || raw === 'marketing') return raw;
  return 'director';
}
