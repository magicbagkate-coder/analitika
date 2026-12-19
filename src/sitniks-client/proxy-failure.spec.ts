import { isProxyFailure } from './proxy-failure';

describe('isProxyFailure', () => {
  it('replaces a read that got no answer through the proxy', () => {
    expect(isProxyFailure({ error: { code: 'ECONNABORTED' }, method: 'GET' })).toBe(true);
  });

  it('never replaces a request Sitniks itself answered', () => {
    expect(isProxyFailure({ error: { response: { status: 429 } }, method: 'GET' })).toBe(false);
  });

  it('replaces a send only when the proxy could not be reached at all', () => {
    expect(isProxyFailure({ error: { code: 'ECONNREFUSED' }, method: 'POST' })).toBe(true);
    expect(isProxyFailure({ error: { code: 'ECONNABORTED' }, method: 'POST' })).toBe(false);
  });
});
