/** The one scope: everything MCP offers is read-only. */
export const OAUTH_SCOPE = 'read';
export const AUTH_CODE_TTL_MS = 10 * 60 * 1000;
/** ChatGPT's refresh behaviour is not documented (2026-12-15): a week-long access token keeps the owner from logging in daily. */
export const ACCESS_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const REFRESH_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000;
/** ChatGPT registers one client per connection; more than this is somebody filling the store. */
export const MAX_CLIENTS = 50;
export const STORE_FILE = '/app/bot-data/mcp-oauth/store.json';

/** ChatGPT's OAuth callbacks (developers.openai.com/apps-sdk/build/auth, read 2026-12-15): the stable one and the per-connection one. */
export const ALLOWED_REDIRECT = /^https:\/\/chatgpt\.com\/(connector_platform_oauth_redirect|connector\/oauth\/[A-Za-z0-9_-]{1,128})$/;
