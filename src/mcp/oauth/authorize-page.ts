import type { AuthorizeRequest } from './oauth.types';

import { OAUTH_TEXTS } from './oauth.texts';

const escape = (value: string): string => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** The owner's consent page: one password field, allow or deny; every request field goes back as a hidden input. */
export function renderAuthorizePage(params: { request: AuthorizeRequest; message?: string }): string {
  const { request, message } = params;
  const hidden = Object.entries({ client_id: request.clientId, redirect_uri: request.redirectUri, state: request.state, code_challenge: request.challenge, resource: request.resource })
    .map(([name, value]) => `<input type="hidden" name="${name}" value="${escape(value)}">`)
    .join('');
  return renderPage(`
    <p>${escape(OAUTH_TEXTS.question)}</p>
    ${message ? `<p class="error">${escape(message)}</p>` : ''}
    <form method="post" action="/oauth/authorize">
      ${hidden}
      <label>${escape(OAUTH_TEXTS.passwordLabel)}<input type="password" name="password" autocomplete="current-password" autofocus></label>
      <div class="buttons"><button name="decision" value="allow">${escape(OAUTH_TEXTS.allow)}</button><button name="decision" value="deny" class="secondary">${escape(OAUTH_TEXTS.deny)}</button></div>
    </form>`);
}

export function renderMessagePage(message: string): string {
  return renderPage(`<p class="error">${escape(message)}</p>`);
}

function renderPage(body: string): string {
  return `<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(OAUTH_TEXTS.title)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:420px;margin:40px auto;padding:0 16px;color:#222}h1{font-size:20px}label{display:block;margin:16px 0}input[type=password]{display:block;width:100%;padding:12px;font-size:16px;margin-top:6px;box-sizing:border-box}.buttons{display:flex;gap:8px}button{flex:1;padding:12px;font-size:16px;border:0;border-radius:8px;background:#c2185b;color:#fff}button.secondary{background:#ddd;color:#222}.error{color:#b00020}</style>
</head><body><h1>${escape(OAUTH_TEXTS.title)}</h1>${body}</body></html>`;
}
