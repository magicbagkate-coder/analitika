import { createSession, sessionSecret, sessionValid } from './dashboard-session';

describe('dashboard session', () => {
  const secret = sessionSecret('scrypt:16384:8:1:salt:hash');
  const now = 1_800_000_000_000;
  const cookieName = 'mb_dash';
  const cookie = (value: string): string => `other=1; ${cookieName}=${value}`;

  it('accepts its own fresh session', () => {
    expect(sessionValid({ cookieName, cookieHeader: cookie(createSession({ secret, now })), secret, now: now + 1000 })).toBe(true);
  });

  it('refuses an expired, forged or foreign session and a missing secret', () => {
    const session = createSession({ secret, now });
    const [expires, signature] = session.split('.');
    expect(sessionValid({ cookieName, cookieHeader: cookie(session), secret, now: now + 31 * 86_400_000 })).toBe(false);
    expect(sessionValid({ cookieName, cookieHeader: cookie(`${Number(expires) + 99_999_999}.${signature}`), secret, now })).toBe(false);
    expect(sessionValid({ cookieName, cookieHeader: cookie(session), secret: sessionSecret('another-password-hash'), now })).toBe(false);
    expect(sessionValid({ cookieName, cookieHeader: cookie(session), secret: null, now })).toBe(false);
    expect(sessionValid({ cookieName, cookieHeader: undefined, secret, now })).toBe(false);
    expect(sessionValid({ cookieName, cookieHeader: cookie('garbage'), secret, now })).toBe(false);
  });
});
