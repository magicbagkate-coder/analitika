import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { widgetPage } from './dashboard-page';
import { DASHBOARD_SCRIPT } from './dashboard-script';
import { PHOTO_HOSTS } from './pick-product-photo';

/** The ChatGPT Apps SDK template that get_dashboard names in its _meta: ChatGPT shows it in the chat with the tool's data. */
export const WIDGET_URI = 'ui://widget/magicbag-dashboard-v5.html';
/** ChatGPT keeps a connector's tool list until it is refreshed: a chat that still asks for an earlier template gets the current page. */
const OLD_WIDGET_URIS = ['ui://widget/magicbag-dashboard-v1.html', 'ui://widget/magicbag-dashboard-v2.html', 'ui://widget/magicbag-dashboard-v3.html', 'ui://widget/magicbag-dashboard-v4.html'];
const WIDGET_MIME = 'text/html+skybridge';

let html: string | null = null;

/** MCP resources/list entry. */
export const WIDGET_RESOURCE = { uri: WIDGET_URI, name: 'MagicBag dashboard', description: 'The director\'s dashboard drawn inside ChatGPT', mimeType: WIDGET_MIME };

export const isWidgetUri = (uri: unknown): uri is string => uri === WIDGET_URI || (typeof uri === 'string' && OLD_WIDGET_URIS.includes(uri));

/** MCP resources/read answer: the page with Chart.js inlined, so the widget loads nothing but the product photos. */
export function readWidget(uri: string = WIDGET_URI): unknown {
  html ??= widgetPage(readFileSync(join(dirname(require.resolve('chart.js')), 'chart.umd.min.js'), 'utf8'), DASHBOARD_SCRIPT);
  return { contents: [{ uri, mimeType: WIDGET_MIME, text: html, _meta: { 'openai/widgetDescription': 'Дашборд MagicBag: лиды и продажи, деньги и качество менеджеров, касания, товар, вкладки с добавленными данными.', 'openai/widgetPrefersBorder': true, 'openai/widgetCSP': { connect_domains: [], resource_domains: PHOTO_HOSTS, redirect_domains: ['https://drive.google.com', 'https://www.magicbag.ua'] } } }] };
}

/** Tool descriptor _meta that makes ChatGPT render the widget for get_dashboard. */
export const WIDGET_TOOL_META = {
  'openai/outputTemplate': WIDGET_URI,
  'openai/toolInvocation/invoking': 'Собираю дашборд…',
  'openai/toolInvocation/invoked': 'Дашборд готов',
  'openai/widgetAccessible': true,
};
