import { createHash, randomBytes, scryptSync } from 'node:crypto';

import { passwordMatches, pkceMatches } from './oauth-crypto';

const VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');

function record(password: string): string {
  const salt = randomBytes(16);
  return `scrypt:16384:8:1:${salt.toString('base64url')}:${scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 }).toString('base64url')}`;
}

describe('pkceMatches', () => {
  it('accepts the verifier of the challenge and refuses any other', () => {
    expect(pkceMatches({ verifier: VERIFIER, challenge: CHALLENGE })).toBe(true);
    expect(pkceMatches({ verifier: `${VERIFIER.slice(0, -1)}x`, challenge: CHALLENGE })).toBe(false);
    expect(pkceMatches({ verifier: 'short', challenge: CHALLENGE })).toBe(false);
  });
});

describe('passwordMatches', () => {
  const stored = record('Сумочка-2026!');

  it('accepts the owner password and refuses anything else', () => {
    expect(passwordMatches({ password: 'Сумочка-2026!', stored })).toBe(true);
    expect(passwordMatches({ password: 'сумочка-2026!', stored })).toBe(false);
    expect(passwordMatches({ password: '', stored })).toBe(false);
  });

  it('stays closed without a stored password or with a broken record', () => {
    expect(passwordMatches({ password: 'x', stored: null })).toBe(false);
    expect(passwordMatches({ password: 'x', stored: 'scrypt:abc' })).toBe(false);
  });
});
