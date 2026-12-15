import { createHash } from 'node:crypto';

import { McpController } from './mcp.controller';

const TOKEN = 'secret-token-for-test';
const STORED = createHash('sha256').update(TOKEN).digest('hex');
const BODY = { jsonrpc: '2.0', id: 1, method: 'ping' };

function request(overrides: { auth?: string; proto?: string; remote?: string; ip?: string; forwardedFor?: string } = {}) {
  return {
    ip: overrides.ip ?? '8.8.8.8',
    body: BODY,
    headers: { authorization: overrides.auth, 'x-forwarded-proto': overrides.proto, 'x-forwarded-for': overrides.forwardedFor },
    socket: { remoteAddress: overrides.remote ?? '172.18.0.1' },
  } as never;
}

function response() {
  const result = { status: 0, json: undefined as unknown, headers: {} as { [key: string]: string } };
  const res = {
    status: (code: number) => { result.status = code; return res; },
    set: (name: string, value: string) => { result.headers[name] = value; return res; },
    json: (body: unknown) => { result.json = body; return res; },
    end: () => res,
  };
  return { res: res as never, result };
}

function build(stored: string | null = STORED, oauthValid = false) {
  const mcp = { handleMessage: jest.fn().mockResolvedValue({ jsonrpc: '2.0', id: 1, result: {} }) };
  const oauth = { verifyAccess: jest.fn().mockReturnValue(oauthValid) };
  const config = { getMcpTokenSha256: () => stored, getMcpPublicBaseUrl: () => 'https://mcp.example.com' };
  return { controller: new McpController(config as never, mcp as never, oauth as never), mcp, oauth };
}

describe('McpController', () => {
  it('answers a request with the right token over HTTPS', async () => {
    const { controller, mcp } = build();
    const { res, result } = response();

    await controller.receive(request({ auth: `Bearer ${TOKEN}`, proto: 'https' }), res);

    expect(result.status).toBe(200);
    expect(mcp.handleMessage).toHaveBeenCalledWith(BODY);
  });

  it('refuses a missing or wrong token with 401 and never reaches BAS', async () => {
    const { controller, mcp } = build();
    const first = response();
    const second = response();

    await controller.receive(request({ proto: 'https' }), first.res);
    await controller.receive(request({ auth: 'Bearer wrong', proto: 'https' }), second.res);

    expect([first.result.status, second.result.status]).toEqual([401, 401]);
    expect(first.result.headers['WWW-Authenticate']).toBe('Bearer resource_metadata="https://mcp.example.com/.well-known/oauth-protected-resource", scope="read"');
    expect(mcp.handleMessage).not.toHaveBeenCalled();
  });

  it('refuses plain HTTP from outside the server, even with the right token', async () => {
    const { controller, mcp } = build();
    const { res, result } = response();

    await controller.receive(request({ auth: `Bearer ${TOKEN}` }), res);

    expect(result.status).toBe(403);
    expect(mcp.handleMessage).not.toHaveBeenCalled();
  });

  it('lets the server itself test over plain HTTP on loopback', async () => {
    const { controller } = build();
    const { res, result } = response();

    await controller.receive(request({ auth: `Bearer ${TOKEN}`, remote: '127.0.0.1' }), res);

    expect(result.status).toBe(200);
  });

  it('stays closed while no token is configured', async () => {
    const { controller } = build(null);
    const { res, result } = response();

    await controller.receive(request({ auth: `Bearer ${TOKEN}`, proto: 'https' }), res);

    expect(result.status).toBe(401);
  });

  it('locks an address out after 20 wrong tokens, even when the next one is right', async () => {
    const { controller } = build();
    for (let index = 0; index < 20; index += 1) await controller.receive(request({ auth: 'Bearer wrong', proto: 'https' }), response().res);
    const { res, result } = response();

    await controller.receive(request({ auth: `Bearer ${TOKEN}`, proto: 'https' }), res);

    expect(result.status).toBe(429);
  });

  it('answers a notification with 202 and an empty body', async () => {
    const { controller, mcp } = build();
    mcp.handleMessage.mockResolvedValueOnce(null);
    const { res, result } = response();

    await controller.receive(request({ auth: `Bearer ${TOKEN}`, proto: 'https' }), res);

    expect(result.status).toBe(202);
  });

  it('behind the HTTPS proxy counts lock-outs per real client, so one attacker cannot lock out the others', async () => {
    const { controller } = build();
    for (let index = 0; index < 20; index += 1) await controller.receive(request({ auth: 'Bearer wrong', proto: 'https', forwardedFor: '6.6.6.6' }), response().res);
    const attacker = response();
    const client = response();

    await controller.receive(request({ auth: `Bearer ${TOKEN}`, proto: 'https', forwardedFor: '6.6.6.6' }), attacker.res);
    await controller.receive(request({ auth: `Bearer ${TOKEN}`, proto: 'https', forwardedFor: '5.5.5.5, 172.18.0.2' }), client.res);

    expect([attacker.result.status, client.result.status]).toEqual([429, 200]);
  });

  it('ignores X-Forwarded-For from a public address: it cannot dodge its own lock-out', async () => {
    const { controller } = build();
    for (let index = 0; index < 20; index += 1) await controller.receive(request({ auth: 'Bearer wrong', proto: 'https', remote: '9.9.9.9', forwardedFor: `1.1.1.${index}` }), response().res);
    const { res, result } = response();

    await controller.receive(request({ auth: `Bearer ${TOKEN}`, proto: 'https', remote: '9.9.9.9', forwardedFor: '1.1.1.99' }), res);

    expect(result.status).toBe(429);
  });

  it('accepts a live OAuth access token issued for this resource (ChatGPT)', async () => {
    const { controller, oauth } = build(null, true);
    const { res, result } = response();

    await controller.receive(request({ auth: 'Bearer oauth-access-token', proto: 'https' }), res);

    expect(result.status).toBe(200);
    expect(oauth.verifyAccess).toHaveBeenCalledWith({ token: 'oauth-access-token', resource: 'https://mcp.example.com/mcp' });
  });
});
