/** Page shell and texts of the director's dashboard (Russian UI, as the owner and the director read it). */
const STYLE = `
:root{--bg:#f6f6f4;--card:#fff;--ink:#191919;--ink2:#666;--line:#e4e4e0;--s1:#257de0;--s2:#f47230;--s3:#00b894;--s4:#f2a600;--s5:#ee7fac;--s6:#008a17;--s7:#6a4ce2;--s8:#ec4647;--good:#0aac23;--bad:#dc3c3d}
@media (prefers-color-scheme:dark){:root{--bg:#111;--card:#191919;--ink:#efefef;--ink2:#9c9c9c;--line:#333;--s1:#338ced;--s2:#e76624;--s3:#00a888;--s4:#d28e05;--s5:#e24d8b;--s6:#0aac23;--s7:#9887ef;--s8:#eb6263;--good:#0aac23;--bad:#eb6263}}
*{box-sizing:border-box}body{margin:0;font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--ink)}
header{padding:16px 20px;display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px}
h1{font-size:20px;margin:0}h2{font-size:15px;margin:0 0 10px}h3{font-size:14px;margin:14px 0 0}.tiles{margin-top:8px}.muted{color:var(--ink2);font-size:12px}
main{padding:0 12px 32px;display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr))}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px;overflow-x:auto;min-width:0}.wide{grid-column:1/-1}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(140px,45%),1fr));gap:10px}
.tile .v{font-size:26px;font-weight:600}.tile .d{font-size:12px}.up{color:var(--good)}.down{color:var(--bad)}
table{border-collapse:collapse;width:100%;font-size:13px}th,td{padding:5px 8px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
th:first-child,td:first-child{text-align:left;white-space:normal}th{color:var(--ink2);font-weight:500;white-space:normal;vertical-align:bottom}
.product{display:flex;align-items:center;gap:10px;color:inherit;min-width:130px}.product img,.nophoto{flex:none;width:56px;height:56px;border-radius:8px;object-fit:cover;background:var(--bg)}
.nophoto{display:grid;place-items:center;font-size:10px;color:var(--ink2);text-align:center}.other{display:block}
.shade{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10}.photobox{position:absolute;left:50%;transform:translateX(-50%);width:min(560px,calc(100% - 24px));background:var(--card);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:10px}
.photobox img{flex:1;min-height:0;width:100%;object-fit:contain}.photobar{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.photobar b{flex:1}.photobar a{color:var(--s1)}
.chart{position:relative;height:220px}button{font:inherit;padding:6px 12px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}
form{max-width:320px;margin:15vh auto;background:var(--card);padding:24px;border-radius:12px;border:1px solid var(--line);display:grid;gap:12px}
nav{display:flex;gap:6px;flex-wrap:wrap;padding:0 20px 12px}nav button.on{background:var(--ink);color:var(--card)}
input{font:inherit;padding:10px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--ink)}.err{color:var(--bad)}`;

const shell = (body: string, script = '', title = 'MagicBag — дашборд'): string =>
  `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${STYLE}</style></head><body>${body}${script}</body></html>`;

/** The same page as one self-contained file for the ChatGPT widget: no requests, the data comes from the tool result. */
export const widgetPage = (chartLibrary: string, script: string): string =>
  shell(
    '<header><h1>MagicBag — дашборд директора</h1><span class="muted" id="updated">Загружаю…</span><button id="refresh">Обновить</button></header><nav id="tabs"></nav><main id="main"></main>',
    `<script>${chartLibrary.replace(/<\/script/gi, '<\\/script')}</script><script>${script}</script>`,
  );

/** The director's page, and the goods alone on a page of their own (owner, 2026-12-23). */
export type DashboardView = 'director' | 'goods';
const VIEW_TITLES = { director: 'MagicBag — дашборд директора', goods: 'MagicBag — товар' };
const VIEW_DATA = { director: '/dashboard/data', goods: '/dashboard/goods/data' };

export const loginPage = (failed: boolean, view: DashboardView = 'director'): string =>
  shell(`<form method="post" action="/dashboard/login"><h1>${view === 'goods' ? VIEW_TITLES.goods : 'MagicBag — дашборд'}</h1><input type="hidden" name="view" value="${view}"><input type="password" name="password" placeholder="Пароль" autocomplete="current-password" autofocus required>${failed ? '<div class="err">Неверный пароль</div>' : ''}<button type="submit">Войти</button></form>`);

export const dashboardPage = (view: DashboardView = 'director'): string =>
  shell(
    `<header><h1>${VIEW_TITLES[view]}</h1><span class="muted" id="updated">Загружаю…</span><button id="refresh">Обновить</button></header><nav id="tabs"></nav><main id="main" data-source="${VIEW_DATA[view]}"></main>`,
    '<script src="/dashboard/chart.js"></script><script src="/dashboard/app.js"></script>',
    VIEW_TITLES[view],
  );

export { DASHBOARD_SCRIPT } from './dashboard-script';
