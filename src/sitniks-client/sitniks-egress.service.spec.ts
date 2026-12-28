import { SitniksEgressService } from './sitniks-egress.service';

const config = (env: Record<string, string>) => ({ get: (name: string) => env[name] }) as never;

describe('SitniksEgressService', () => {
  it('sends everything straight when no proxy is set', () => {
    const service = new SitniksEgressService(config({}));
    expect(service.forLane('touch-new-bot')).toEqual({ lane: 'touch-new-bot', agent: null, limiter: null });
  });

  it('gives each lane its own proxy and limiter, and one to the lanes that share an address', () => {
    const service = new SitniksEgressService(config({ SITNIKS_PROXY_TOUCH_NEW_BOT: 'http://u:p@1.1.1.1:80', SITNIKS_PROXY_JUNIOR: 'http://u:p@2.2.2.2:80', SITNIKS_PROXY_REPORTS: 'http://u:p@2.2.2.2:80' }));
    const newBot = service.forLane('touch-new-bot');
    const junior = service.forLane('junior');
    expect(newBot.agent).not.toBeNull();
    expect(newBot.limiter).not.toBe(junior.limiter);
    expect(service.forLane('reports').limiter).toBe(junior.limiter);
    expect(service.forLane('touch-vybir').agent).toBeNull();
  });

  it('takes several proxies of a lane in turn and skips a failed one', () => {
    const service = new SitniksEgressService(config({ SITNIKS_PROXY_JUNIOR: 'http://u:p@1.1.1.1:80, http://u:p@2.2.2.2:80, http://u:p@3.3.3.3:80' }));
    const taken = [1, 2, 3, 4].map(() => service.forLane('junior').agent);
    expect(new Set(taken).size).toBe(3);
    expect(taken[3]).toBe(taken[0]);

    const working = [1, 2, 3, 4].map(() => service.forLane('junior', (egress) => egress.agent === taken[0]).agent);
    expect(working).not.toContain(taken[0]);
    expect(service.forLane('junior', () => true).agent).not.toBeNull();
  });
});
