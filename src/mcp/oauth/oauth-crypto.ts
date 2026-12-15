import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');
export const randomToken = (): string => randomBytes(32).toString('base64url');

/** PKCE S256: the verifier's SHA-256, base64url without padding, must equal the challenge sent at authorization. */
export function pkceMatches(params: { verifier: string; challenge: string }): boolean {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(params.verifier)) return false;
  const computed = Buffer.from(createHash('sha256').update(params.verifier).digest('base64url'));
  const expected = Buffer.from(params.challenge);
  return computed.length === expected.length && timingSafeEqual(computed, expected);
}

/**
 * The owner's login password, stored as "scrypt:N:r:p:salt:hash" (base64url; no "$", which docker env files would read as a
 * variable). Written by /home/cloud/set_mcp_password.sh; the plain password never reaches the server's files.
 */
export function passwordMatches(params: { password: string; stored: string | null }): boolean {
  const parts = params.stored?.split(':') ?? [];
  if (parts.length !== 6 || parts[0] !== 'scrypt' || params.password.length === 0) return false;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  const salt = Buffer.from(parts[4], 'base64url');
  const expected = Buffer.from(parts[5], 'base64url');
  if (![N, r, p].every((value) => Number.isInteger(value) && value > 0) || expected.length < 16) return false;
  const computed = scryptSync(params.password, salt, expected.length, { N, r, p, maxmem: 256 * 1024 * 1024 });
  return timingSafeEqual(computed, expected);
}
