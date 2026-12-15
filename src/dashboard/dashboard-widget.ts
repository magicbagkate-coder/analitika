import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { widgetPage } from './dashboard-page';
import { DASHBOARD_SCRIPT } from './dashboard-script';

/** The ChatGPT Apps SDK template that get_dashboard names in its _meta: ChatGPT shows it in the chat with the tool's data. */
export const WIDGET_URI = 'ui://widget/magicbag-dashboard-v1.html';
const WIDGET_MIME = 'text/html+skybridge';

let html: string | null = null;

/** MCP resources/list entry. */
export const WIDGET_RESOURCE = { uri: WIDGET_URI, name: 'MagicBag dashboard', description: 'The director\'s dashboard drawn inside ChatGPT', mimeType: WIDGET_MIME };

/** MCP resources/read answer: the page with Chart.js inlined, so the widget makes no requests of its own. */
export function readWidget(): unknown {
  html ??= widgetPage(readFileSync(join(dirname(require.resolve('chart.js')), 'chart.umd.min.js'), 'utf8'), DASHBOARD_SCRIPT);
  return { contents: [{ uri: WIDGET_URI, mimeType: WIDGET_MIME, text: html, _meta: { 'openai/widgetDescription': 'Дашборд MagicBag: лиды и продажи, деньги и качество менеджеров, касания, товар, вкладки с добавленными данными.', 'openai/widgetPrefersBorder': true, 'openai/widgetCSP': { connect_domains: [], resource_domains: [] } } }] };
}

/** Tool descriptor _meta that makes ChatGPT render the widget for get_dashboard. */
export const WIDGET_TOOL_META = {
  'openai/outputTemplate': WIDGET_URI,
  'openai/toolInvocation/invoking': 'Собираю дашборд…',
  'openai/toolInvocation/invoked': 'Дашборд готов',
  'openai/widgetAccessible': true,
};
