import { createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'mb_dash';
/** The session of someone who knows only the password of «Товар»; signed with that password's own key, so it opens nothing else. */
export const GOODS_COOKIE = 'mb_goods';
export const SESSION_DAYS = 30;
const DAY_MS = 86_400_000;

/** The signing key comes from the stored password hash: a new password ends every open session. */
export const sessionSecret = (passwordHash: string): string => createHmac('sha256', passwordHash).update('dashboard-session').digest('hex');

const sign = (secret: string, expires: string): string => createHmac('sha256', secret).update(expires).digest('base64url');

/** «<expires ms>.<HMAC>»: nothing to store on the server, valid until it expires or the password changes. */
export function createSession(params: { secret: string; now: number }): string {
  const expires = String(params.now + SESSION_DAYS * DAY_MS);
  return `${expires}.${sign(params.secret, expires)}`;
}

/** Whether the request's cookie header carries an unexpired session signed with this secret. */
export function sessionValid(params: { cookieHeader: string | undefined; secret: string | null; now: number; cookieName?: string }): boolean {
  if (!params.secret) return false;
  const prefix = `${params.cookieName ?? SESSION_COOKIE}=`;
  const cookie = (params.cookieHeader ?? '').split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  const [expires, signature] = (cookie?.slice(prefix.length) ?? '').split('.');
  if (!expires || !signature || !/^\d+$/.test(expires) || Number(expires) <= params.now) return false;
  const given = Buffer.from(signature);
  const expected = Buffer.from(sign(params.secret, expires));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
