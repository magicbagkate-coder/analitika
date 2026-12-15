import { describeRefused, isAllowedRedirect, matchesRegistered } from './redirect-uri';

describe('isAllowedRedirect', () => {
  it('accepts ChatGPT web callbacks and loopback addresses of desktop apps', () => {
    expect(isAllowedRedirect('https://chatgpt.com/connector_platform_oauth_redirect')).toBe(true);
    expect(isAllowedRedirect('https://chatgpt.com/connector/oauth/abc_123')).toBe(true);
    expect(isAllowedRedirect('http://127.0.0.1:53117/callback')).toBe(true);
    expect(isAllowedRedirect('http://localhost:8765/oauth/callback')).toBe(true);
    expect(isAllowedRedirect('http://[::1]:4000/cb')).toBe(true);
    expect(isAllowedRedirect('http://127.0.0.1/callback')).toBe(true);
  });

  it('refuses every other address, including tricks that only look local', () => {
    expect(isAllowedRedirect('https://evil.example.com/cb')).toBe(false);
    expect(isAllowedRedirect('http://127.0.0.1.evil.com/cb')).toBe(false);
    expect(isAllowedRedirect('http://127.0.0.1:80@evil.com/cb')).toBe(false);
    expect(isAllowedRedirect('http://localhost.evil.com:80/cb')).toBe(false);
    expect(isAllowedRedirect('http://192.168.1.5:8080/cb')).toBe(false);
    expect(isAllowedRedirect('http://127.0.0.1:99999/cb')).toBe(false);
    expect(isAllowedRedirect('http://127.0.0.1:5000/cb?next=https://evil.com')).toBe(false);
    expect(isAllowedRedirect('https://chatgpt.com.evil.com/connector_platform_oauth_redirect')).toBe(false);
  });
});

describe('matchesRegistered', () => {
  it('lets a loopback callback come back on another port (RFC 8252), same host and path', () => {
    expect(matchesRegistered({ requested: 'http://127.0.0.1:61234/callback', registered: ['http://127.0.0.1:53117/callback'] })).toBe(true);
    expect(matchesRegistered({ requested: 'http://127.0.0.1:61234/callback', registered: ['http://127.0.0.1/callback'] })).toBe(true);
  });

  it('still refuses another host or path, and keeps web callbacks exact', () => {
    expect(matchesRegistered({ requested: 'http://localhost:61234/callback', registered: ['http://127.0.0.1:53117/callback'] })).toBe(false);
    expect(matchesRegistered({ requested: 'http://127.0.0.1:61234/other', registered: ['http://127.0.0.1:53117/callback'] })).toBe(false);
    expect(matchesRegistered({ requested: 'https://chatgpt.com/connector/oauth/x', registered: ['https://chatgpt.com/connector/oauth/y'] })).toBe(false);
  });
});

describe('describeRefused', () => {
  it('drops the query string before logging', () => {
    expect(describeRefused('myapp://cb?token=secret')).toBe('myapp://cb');
  });
});
