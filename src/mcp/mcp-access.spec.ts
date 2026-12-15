import { createHash } from 'node:crypto';

import { AccessLimiter, tokenMatches } from './mcp-access';

const TOKEN = 'correct-horse-battery-staple';
const STORED = createHash('sha256').update(TOKEN).digest('hex');

describe('tokenMatches', () => {
  it('accepts the right bearer token', () => {
    expect(tokenMatches({ header: `Bearer ${TOKEN}`, storedSha256: STORED })).toBe(true);
  });

  it('refuses a wrong token, a missing header and a non-bearer scheme', () => {
    expect(tokenMatches({ header: 'Bearer nope', storedSha256: STORED })).toBe(false);
    expect(tokenMatches({ header: undefined, storedSha256: STORED })).toBe(false);
    expect(tokenMatches({ header: `Basic ${TOKEN}`, storedSha256: STORED })).toBe(false);
  });

  it('refuses everything while no token is configured (the endpoint is closed)', () => {
    expect(tokenMatches({ header: `Bearer ${TOKEN}`, storedSha256: null })).toBe(false);
  });

  it('refuses a stored value that is not a full SHA-256', () => {
    expect(tokenMatches({ header: `Bearer ${TOKEN}`, storedSha256: 'abcd' })).toBe(false);
  });
});

describe('AccessLimiter', () => {
  it('lets 60 requests a minute through and then says stop, per address', () => {
    let now = 0;
    const limiter = new AccessLimiter(() => now);
    for (let index = 0; index < 60; index += 1) expect(limiter.allow('1.1.1.1')).toBe(true);

    expect(limiter.allow('1.1.1.1')).toBe(false);
    expect(limiter.allow('2.2.2.2')).toBe(true);
    now += 61_000;
    expect(limiter.allow('1.1.1.1')).toBe(true);
  });

  it('locks an address out after 20 failed sign-ins and frees it after ten minutes', () => {
    let now = 0;
    const limiter = new AccessLimiter(() => now);
    for (let index = 0; index < 20; index += 1) limiter.recordFailure('3.3.3.3');

    expect(limiter.allow('3.3.3.3')).toBe(false);
    now += 10 * 60 * 1000 + 1;
    expect(limiter.allow('3.3.3.3')).toBe(true);
  });
});
