import { ALLOWED_REDIRECT } from './oauth.constants';

/**
 * Native apps (the ChatGPT desktop app, 2026-12-15) take the login back on their own computer: http on a loopback address
 * with a port chosen at run time (RFC 8252 §7.3). Only 127.0.0.1, [::1] and localhost, plain path, no query or fragment.
 */
const LOOPBACK = /^http:\/\/(127\.0\.0\.1|\[::1\]|localhost)(:(\d{1,5}))?(\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]*)?$/;

type Loopback = { host: string; path: string };

function asLoopback(uri: string): Loopback | null {
  const match = LOOPBACK.exec(uri);
  if (!match) return null;
  const port = match[3] ? Number(match[3]) : 80;
  return port >= 1 && port <= 65535 ? { host: match[1], path: match[4] || '/' } : null;
}

/** Whether a redirect URI may be registered at all: ChatGPT's web callbacks or a loopback one. Nothing else outside. */
export function isAllowedRedirect(uri: string): boolean {
  return ALLOWED_REDIRECT.test(uri) || asLoopback(uri) !== null;
}

/**
 * Whether the URI in an authorization request is one the client registered. Exact match, except that a loopback URI
 * matches with any port (RFC 8252 §7.3: the port is only known when the app starts listening).
 */
export function matchesRegistered(params: { requested: string; registered: string[] }): boolean {
  const { requested, registered } = params;
  if (registered.includes(requested)) return true;
  const wanted = asLoopback(requested);
  if (!wanted) return false;
  return registered.some((uri) => {
    const known = asLoopback(uri);
    return known !== null && known.host === wanted.host && known.path === wanted.path;
  });
}

/** What the log may say about a refused URI: its shape, cut short, never a query string (it could carry a secret). */
export const describeRefused = (uri: string): string => uri.split(/[?#]/)[0].slice(0, 120);
