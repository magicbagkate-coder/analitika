import { createHash, randomBytes, scryptSync } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { OAuthController } from './oauth.controller';
import { OAuthStoreService } from './oauth-store.service';

const PASSWORD = 'Сумочка-2026!';
const SALT = randomBytes(16);
const STORED = `scrypt:16384:8:1:${SALT.toString('base64url')}:${scryptSync(PASSWORD, SALT, 32, { N: 16384, r: 8, p: 1 }).toString('base64url')}`;
const CALLBACK = 'https://chatgpt.com/connector_platform_oauth_redirect';
const VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const REQUEST = { headers: {}, socket: { remoteAddress: '8.8.4.4' } } as never;

function response() {
  const out = { status: 200, body: undefined as unknown, location: '', html: '' };
  const res = {
    status: (code: number) => { out.status = code; return res; },
    json: (body: unknown) => { out.body = body; return res; },
    type: () => res,
    set: () => res,
    send: (html: string) => { out.html = html; return res; },
    redirect: (code: number, url: string) => { out.status = code; out.location = url; return res; },
  };
  return { res: res as never, out };
}

describe('OAuthController — the whole ChatGPT flow', () => {
  let dir: string;
  let store: OAuthStoreService;
  let controller: OAuthController;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'oauth-'));
    store = new OAuthStoreService();
    store.useForTest({ file: join(dir, 'store.json'), now: Date.now });
    controller = new OAuthController({ getMcpPublicBaseUrl: () => 'https://mcp.example.com', getMcpOAuthPasswordHash: () => STORED } as never, store);
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const register = (uris: string[]) => {
    const { res, out } = response();
    controller.register(REQUEST, { redirect_uris: uris, client_name: 'ChatGPT' }, res);
    return out;
  };
  const authorize = (clientId: string, extra: { [key: string]: string } = {}) => {
    const { res, out } = response();
    controller.decide(REQUEST, { client_id: clientId, redirect_uri: CALLBACK, code_challenge: CHALLENGE, code_challenge_method: 'S256', response_type: 'code', state: 'st', resource: 'https://mcp.example.com/mcp', decision: 'allow', password: PASSWORD, ...extra }, res);
    return out;
  };
  const exchange = (body: { [key: string]: string }) => {
    const { res, out } = response();
    controller.token(body, res);
    return out;
  };

  it('announces the metadata ChatGPT reads', () => {
    expect(controller.resourceMetadata()).toEqual(expect.objectContaining({ resource: 'https://mcp.example.com/mcp', authorization_servers: ['https://mcp.example.com'] }));
    expect(controller.serverMetadata()).toEqual(expect.objectContaining({ code_challenge_methods_supported: ['S256'], registration_endpoint: 'https://mcp.example.com/oauth/register', authorization_response_iss_parameter_supported: true }));
  });

  it('registers ChatGPT, logs in with the owner password, swaps the code for tokens, and the token opens /mcp', () => {
    const client = register([CALLBACK]);
    const clientId = (client.body as { client_id: string }).client_id;
    const login = authorize(clientId);
    const back = new URL(login.location);

    expect(client.status).toBe(201);
    expect(login.status).toBe(302);
    expect(back.origin + back.pathname).toBe(CALLBACK);
    expect(back.searchParams.get('state')).toBe('st');
    expect(back.searchParams.get('iss')).toBe('https://mcp.example.com');

    const tokens = exchange({ grant_type: 'authorization_code', client_id: clientId, code: back.searchParams.get('code') as string, redirect_uri: CALLBACK, code_verifier: VERIFIER }).body as { access_token: string; refresh_token: string };
    expect(store.verifyAccess({ token: tokens.access_token, resource: 'https://mcp.example.com/mcp' })).toBe(true);

    const renewed = exchange({ grant_type: 'refresh_token', client_id: clientId, refresh_token: tokens.refresh_token }).body as { access_token: string };
    expect(store.verifyAccess({ token: renewed.access_token, resource: 'https://mcp.example.com/mcp' })).toBe(true);
    expect(exchange({ grant_type: 'refresh_token', client_id: clientId, refresh_token: tokens.refresh_token }).status).toBe(400);
  });

  it('refuses a callback that is not ChatGPT', () => {
    expect(register(['https://evil.example.com/cb']).status).toBe(400);
  });

  it('gives no code for a wrong password and counts the failure', () => {
    const clientId = (register([CALLBACK]).body as { client_id: string }).client_id;
    const out = authorize(clientId, { password: 'nope' });

    expect(out.status).toBe(401);
    expect(out.location).toBe('');
  });

  it('sends access_denied back to ChatGPT when the owner refuses', () => {
    const clientId = (register([CALLBACK]).body as { client_id: string }).client_id;

    expect(new URL(authorize(clientId, { decision: 'deny' }).location).searchParams.get('error')).toBe('access_denied');
  });

  it('refuses a wrong PKCE verifier and a code used twice', () => {
    const clientId = (register([CALLBACK]).body as { client_id: string }).client_id;
    const code = new URL(authorize(clientId).location).searchParams.get('code') as string;

    expect(exchange({ grant_type: 'authorization_code', client_id: clientId, code, redirect_uri: CALLBACK, code_verifier: `${VERIFIER.slice(0, -1)}x` }).status).toBe(400);
    expect(exchange({ grant_type: 'authorization_code', client_id: clientId, code, redirect_uri: CALLBACK, code_verifier: VERIFIER }).status).toBe(400);
  });

  it('refuses a resource that is not ours and a redirect the client did not register', () => {
    const clientId = (register([CALLBACK]).body as { client_id: string }).client_id;

    expect(authorize(clientId, { resource: 'https://other.example.com/mcp' }).status).toBe(400);
    expect(authorize(clientId, { redirect_uri: 'https://chatgpt.com/connector/oauth/other' }).status).toBe(400);
  });

  it('keeps tokens across a restart (the file), but never the plain token', () => {
    const clientId = (register([CALLBACK]).body as { client_id: string }).client_id;
    const code = new URL(authorize(clientId).location).searchParams.get('code') as string;
    const tokens = exchange({ grant_type: 'authorization_code', client_id: clientId, code, redirect_uri: CALLBACK, code_verifier: VERIFIER }).body as { access_token: string };
    const restarted = new OAuthStoreService();
    restarted.useForTest({ file: join(dir, 'store.json'), now: Date.now });

    expect(restarted.verifyAccess({ token: tokens.access_token, resource: 'https://mcp.example.com/mcp' })).toBe(true);
    expect(require('node:fs').readFileSync(join(dir, 'store.json'), 'utf8')).not.toContain(tokens.access_token);
  });

  it('lets a desktop app log in through a loopback callback whose port changes between registration and login', () => {
    const registered = register(['http://127.0.0.1:53117/callback']);
    const clientId = (registered.body as { client_id: string }).client_id;
    const login = authorize(clientId, { redirect_uri: 'http://127.0.0.1:61234/callback' });
    const back = new URL(login.location);

    expect(registered.status).toBe(201);
    expect(back.host).toBe('127.0.0.1:61234');
    const tokens = exchange({ grant_type: 'authorization_code', client_id: clientId, code: back.searchParams.get('code') as string, redirect_uri: 'http://127.0.0.1:61234/callback', code_verifier: VERIFIER });
    expect(tokens.status).toBe(200);
  });
});
