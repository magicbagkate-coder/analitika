import { scryptSync } from 'node:crypto';

import { DashboardController } from './dashboard.controller';
import { DASHBOARD_VIEWS } from './dashboard-views';

const SESSION_COOKIE = DASHBOARD_VIEWS.director.cookieName;

const salt = Buffer.from('fixed-salt-for-test');
const hashOf = (password: string): string => `scrypt:1024:8:1:${salt.toString('base64url')}:${scryptSync(password, salt, 32, { N: 1024, r: 8, p: 1 }).toString('base64url')}`;
const stored = hashOf('right-password');
const pagePasswords = { goods: hashOf('goods-password'), sales: hashOf('sales-password'), marketing: hashOf('marketing-password') };

type Captured = { status: number; body: unknown; cookie?: { name: string; value: string; options: { [key: string]: unknown } }; redirect?: string };

function fakeResponse(captured: Captured): never {
  const response = {
    status: (code: number) => { captured.status = code; return response; },
    set: () => response,
    type: () => response,
    send: (body: unknown) => { captured.body = body; return response; },
    json: (body: unknown) => { captured.body = body; return response; },
    cookie: (name: string, value: string, options: { [key: string]: unknown }) => { captured.cookie = { name, value, options }; return response; },
    redirect: (code: number, url: string) => { captured.status = code; captured.redirect = url; return response; },
  };
  return response as never;
}

const request = (params: { https?: boolean; cookie?: string; address?: string }): never =>
  ({ headers: { 'x-forwarded-proto': params.https === false ? 'http' : 'https', 'x-forwarded-for': params.address ?? '1.2.3.4', cookie: params.cookie }, socket: { remoteAddress: '172.20.0.5' } }) as never;

describe('DashboardController', () => {
  const data = { build: jest.fn().mockResolvedValue({ sales: {} }), buildGoods: jest.fn().mockResolvedValue({ products: {} }), buildSales: jest.fn().mockResolvedValue({ managers: {} }), buildMarketing: jest.fn().mockResolvedValue({ smm: {} }) };
  let controller: DashboardController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new DashboardController({ getMcpOAuthPasswordHash: () => stored, getDashboardPasswordHash: (page: 'goods' | 'sales' | 'marketing') => pagePasswords[page] } as never, data as never);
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

  it('keeps the goods page behind the same sign-in and comes back to it afterwards', async () => {
    const page: Captured = { status: 200, body: null };
    controller.goodsPage(request({}), fakeResponse(page));
    expect(String(page.body)).toContain('name="password"');
    const refused: Captured = { status: 200, body: null };
    await controller.goodsData(request({}), fakeResponse(refused));
    expect(refused.status).toBe(401);
    expect(data.buildGoods).not.toHaveBeenCalled();

    const login: Captured = { status: 200, body: null };
    controller.login(request({}), fakeResponse(login), { password: 'right-password', view: 'goods' });
    expect(login.redirect).toBe('/dashboard/goods');
    const json: Captured = { status: 200, body: null };
    await controller.goodsData(request({ cookie: `${SESSION_COOKIE}=${login.cookie?.value}` }), fakeResponse(json));
    expect(json.body).toEqual({ products: {} });
  });

  it.each(['goods', 'sales', 'marketing'] as const)('opens only its own page with the password of %s', async (view) => {
    const readers = { director: 'dashboardData', goods: 'goodsData', sales: 'salesData', marketing: 'marketingData' } as const;
    const { path, cookieName } = DASHBOARD_VIEWS[view];
    const login: Captured = { status: 200, body: null };
    controller.login(request({}), fakeResponse(login), { password: `${view}-password`, view });
    expect(login).toMatchObject({ redirect: path, cookie: { name: cookieName, options: { httpOnly: true, secure: true, path } } });

    const token = login.cookie?.value;
    const allowed: Captured = { status: 200, body: null };
    await controller[readers[view]](request({ cookie: `${cookieName}=${token}` }), fakeResponse(allowed));
    expect(allowed.status).toBe(200);

    // Neither as it is nor renamed to another page's cookie does this session open anything else.
    const foreign = (['director', 'goods', 'sales', 'marketing'] as const).filter((other) => other !== view);
    for (const other of foreign) {
      for (const name of [cookieName, DASHBOARD_VIEWS[other].cookieName]) {
        const refused: Captured = { status: 200, body: null };
        await controller[readers[other]](request({ cookie: `${name}=${token}` }), fakeResponse(refused));
        expect(refused.status).toBe(401);
      }
      const otherForm: Captured = { status: 200, body: null };
      controller.login(request({}), fakeResponse(otherForm), { password: `${view}-password`, view: other });
      expect(otherForm.status).toBe(401);
      expect(otherForm.cookie).toBeUndefined();
    }
    expect(data.build).not.toHaveBeenCalled();
  });

  it('opens the sales page with the director\'s password too', async () => {
    const login: Captured = { status: 200, body: null };
    controller.login(request({}), fakeResponse(login), { password: 'right-password', view: 'sales' });
    expect(login.redirect).toBe('/dashboard/sales');
    const json: Captured = { status: 200, body: null };
    await controller.salesData(request({ cookie: `${SESSION_COOKIE}=${login.cookie?.value}` }), fakeResponse(json));
    expect(json.body).toEqual({ managers: {} });
  });

  it('never sends the browser to an address taken from the form', () => {
    const login: Captured = { status: 200, body: null };
    controller.login(request({}), fakeResponse(login), { password: 'right-password', view: 'https://evil.example' });
    expect(login.redirect).toBe('/dashboard');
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
