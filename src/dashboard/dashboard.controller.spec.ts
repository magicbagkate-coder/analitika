import { scryptSync } from 'node:crypto';

import { DashboardController } from './dashboard.controller';
import { SESSION_COOKIE } from './dashboard-session';

const salt = Buffer.from('fixed-salt-for-test');
const stored = `scrypt:1024:8:1:${salt.toString('base64url')}:${scryptSync('right-password', salt, 32, { N: 1024, r: 8, p: 1 }).toString('base64url')}`;

type Captured = { status: number; body: unknown; cookie?: { value: string; options: { [key: string]: unknown } }; redirect?: string };

function fakeResponse(captured: Captured): never {
  const response = {
    status: (code: number) => { captured.status = code; return response; },
    set: () => response,
    type: () => response,
    send: (body: unknown) => { captured.body = body; return response; },
    json: (body: unknown) => { captured.body = body; return response; },
    cookie: (_name: string, value: string, options: { [key: string]: unknown }) => { captured.cookie = { value, options }; return response; },
    redirect: (code: number, url: string) => { captured.status = code; captured.redirect = url; return response; },
  };
  return response as never;
}

const request = (params: { https?: boolean; cookie?: string; address?: string }): never =>
  ({ headers: { 'x-forwarded-proto': params.https === false ? 'http' : 'https', 'x-forwarded-for': params.address ?? '1.2.3.4', cookie: params.cookie }, socket: { remoteAddress: '172.20.0.5' } }) as never;

describe('DashboardController', () => {
  const data = { build: jest.fn().mockResolvedValue({ sales: {} }) };
  let controller: DashboardController;

  beforeEach(() => {
    controller = new DashboardController({ getMcpOAuthPasswordHash: () => stored } as never, data as never);
  });

  it('shows the login form, not the data, without a session', async () => {
    const page: Captured = { status: 200, body: null };
    controller.page(request({}), fakeResponse(page));
    expect(String(page.body)).toContain('name="password"');

    const json: Captured = { status: 200, body: null };
    await controller.dashboardData(request({}), fakeResponse(json));
    expect(json.status).toBe(401);
    expect(data.build).not.toHaveBeenCalled();
  });

  it('refuses a wrong password and signs in with the right one into a secure http-only cookie', async () => {
    const wrong: Captured = { status: 200, body: null };
    controller.login(request({}), fakeResponse(wrong), { password: 'nope' });
    expect(wrong.status).toBe(401);
    expect(wrong.cookie).toBeUndefined();

    const right: Captured = { status: 200, body: null };
    controller.login(request({}), fakeResponse(right), { password: 'right-password' });
    expect(right.redirect).toBe('/dashboard');
    expect(right.cookie?.options).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', path: '/dashboard' });

    const json: Captured = { status: 200, body: null };
    await controller.dashboardData(request({ cookie: `${SESSION_COOKIE}=${right.cookie?.value}` }), fakeResponse(json));
    expect(json.body).toEqual({ sales: {} });
  });

  it('refuses plain http and locks an address out after repeated wrong passwords', () => {
    const plain: Captured = { status: 200, body: null };
    controller.page(request({ https: false }), fakeResponse(plain));
    expect(plain.status).toBe(403);

    for (let attempt = 0; attempt < 20; attempt += 1) controller.login(request({ address: '9.9.9.9' }), fakeResponse({ status: 200, body: null }), { password: 'x' });
    const locked: Captured = { status: 200, body: null };
    controller.login(request({ address: '9.9.9.9' }), fakeResponse(locked), { password: 'right-password' });
    expect(locked.status).toBe(429);
    expect(locked.cookie).toBeUndefined();
  });
});

describe('DashboardController chart library', () => {
  it('serves the bundled Chart.js file', () => {
    const controller = new DashboardController({ getMcpOAuthPasswordHash: () => null } as never, {} as never);
    const captured: Captured = { status: 200, body: null };
    controller.chartLibrary(request({}), fakeResponse(captured));
    expect(String(captured.body)).toContain('Chart');
  });
});
