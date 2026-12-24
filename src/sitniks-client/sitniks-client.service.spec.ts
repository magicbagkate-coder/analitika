import { HttpService } from '@nestjs/axios';
import { Test } from '@nestjs/testing';
import { of, throwError } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';
import { SitniksClientService } from './sitniks-client.service';
import { SitniksEgressService, type SitniksEgress } from './sitniks-egress.service';
import { runInSitniksLane, type SitniksLane } from './sitniks-lane';

function rateLimited(): Error {
  return Object.assign(new Error('Request failed with status code 429'), { response: { status: 429, headers: {} } });
}

describe('SitniksClientService', () => {
  let service: SitniksClientService;
  let httpService: { get: jest.Mock; post: jest.Mock; put: jest.Mock };
  let egressByLane: Map<SitniksLane, SitniksEgress>;
  const proxyAgent = { proxy: 'agent' };

  beforeEach(async () => {
    jest.useFakeTimers();
    httpService = { get: jest.fn(), post: jest.fn(), put: jest.fn() };
    egressByLane = new Map([['touch-new-bot', { lane: 'touch-new-bot', agent: proxyAgent as never, limiter: null }]]);
    const egress = { forLane: (lane: SitniksLane) => egressByLane.get(lane) ?? { lane, agent: null, limiter: null } };

    const module = await Test.createTestingModule({
      providers: [
        SitniksClientService,
        { provide: HttpService, useValue: httpService },
        { provide: AppConfigService, useValue: { getSitniksApiUrl: () => 'https://sitniks.test', getSitniksApiKey: () => 'secret' } },
        { provide: SitniksEgressService, useValue: egress },
      ],
    }).compile();
    service = module.get(SitniksClientService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('sends the request to the base url with the bearer token', async () => {
    httpService.get.mockReturnValue(of({ data: { count: 1 } }));

    await expect(service.get('/open-api/chats', { limit: 1 })).resolves.toEqual({ count: 1 });

    expect(httpService.get).toHaveBeenCalledWith('https://sitniks.test/open-api/chats', expect.objectContaining({ headers: { Authorization: 'Bearer secret' }, params: { limit: 1 } }));
  });

  it('waits and repeats a GET that hit the rate limit instead of failing the chat', async () => {
    httpService.get.mockReturnValueOnce(throwError(() => rateLimited())).mockReturnValue(of({ data: 'ok' }));

    const pending = service.get('/open-api/chats/1/messages');
    await jest.advanceTimersByTimeAsync(2_000);

    await expect(pending).resolves.toBe('ok');
    expect(httpService.get).toHaveBeenCalledTimes(2);
  });

  it('does the same for a PUT (tagging a chat)', async () => {
    httpService.put.mockReturnValueOnce(throwError(() => rateLimited())).mockReturnValue(of({ data: undefined }));

    const pending = service.put('/open-api/chats/1', { tags: [] });
    await jest.advanceTimersByTimeAsync(2_000);

    await expect(pending).resolves.toBeUndefined();
    expect(httpService.put).toHaveBeenCalledTimes(2);
  });

  it('sends a request straight from the server outside any proxied lane, as before', async () => {
    httpService.get.mockReturnValue(of({ data: 1 }));
    await service.get('/open-api/chats');
    expect(httpService.get.mock.calls[0][1]).not.toHaveProperty('httpsAgent');
  });

  it('sends the requests of a proxied lane through its proxy', async () => {
    httpService.get.mockReturnValue(of({ data: 1 }));
    await runInSitniksLane('touch-new-bot', () => service.get('/open-api/chats'));
    expect(httpService.get.mock.calls[0][1]).toEqual(expect.objectContaining({ httpsAgent: proxyAgent, proxy: false }));
  });

  it('repeats a read straight from the server when the proxy does not answer', async () => {
    const timeout = Object.assign(new Error('timeout of 30000ms exceeded'), { code: 'ECONNABORTED' });
    httpService.get.mockReturnValueOnce(throwError(() => timeout)).mockReturnValue(of({ data: 'ok' }));
    await expect(runInSitniksLane('touch-new-bot', () => service.get('/open-api/chats'))).resolves.toBe('ok');
    expect(httpService.get.mock.calls[1][1]).not.toHaveProperty('httpsAgent');
  });

  it('leaves a failed proxy alone for 10 minutes, then tries it again', async () => {
    const refused = Object.assign(new Error('connect ETIMEDOUT 10.0.0.1:1'), { code: 'ETIMEDOUT' });
    httpService.get.mockReturnValueOnce(throwError(() => refused)).mockReturnValue(of({ data: 'ok' }));
    await runInSitniksLane('touch-new-bot', () => service.get('/open-api/chats'));
    await runInSitniksLane('touch-new-bot', () => service.get('/open-api/chats'));
    expect(httpService.get.mock.calls[2][1]).not.toHaveProperty('httpsAgent');

    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60 * 1000);
    await runInSitniksLane('touch-new-bot', () => service.get('/open-api/chats'));
    expect(httpService.get.mock.calls[3][1]).toEqual(expect.objectContaining({ httpsAgent: proxyAgent }));
    jest.restoreAllMocks();
  });

  it('never repeats a message send straight after a proxy timeout, so the client cannot get it twice', async () => {
    const timeout = Object.assign(new Error('timeout of 30000ms exceeded'), { code: 'ECONNABORTED' });
    httpService.post.mockReturnValue(throwError(() => timeout));
    await expect(runInSitniksLane('touch-new-bot', () => service.post('/open-api/chats/1/messages', { text: 'x' }))).rejects.toThrow('timeout');
    expect(httpService.post).toHaveBeenCalledTimes(1);
  });

  it('sends a message straight when the proxy could not be reached at all', async () => {
    const refused = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
    httpService.post.mockReturnValueOnce(throwError(() => refused)).mockReturnValue(of({ data: 'sent' }));
    await expect(runInSitniksLane('touch-new-bot', () => service.post('/open-api/chats/1/messages', { text: 'x' }))).resolves.toBe('sent');
  });

  it('goes straight, a message too, when the proxy ran out of its paid traffic', async () => {
    const unpaid = Object.assign(new Error('Request failed with status code 402'), { code: 'ERR_BAD_REQUEST', response: { status: 402 } });
    httpService.post.mockReturnValueOnce(throwError(() => unpaid)).mockReturnValue(of({ data: 'sent' }));
    await expect(runInSitniksLane('touch-new-bot', () => service.post('/open-api/chats/1/messages', { text: 'x' }))).resolves.toBe('sent');
    expect(httpService.post.mock.calls[1][1]).toEqual({ text: 'x' });
    expect(httpService.post.mock.calls[1][2]).not.toHaveProperty('httpsAgent');
  });

  it('keeps the requests that replace a dead proxy under the limit of one address', async () => {
    const unpaid = Object.assign(new Error('402'), { response: { status: 402 } });
    httpService.get.mockReturnValueOnce(throwError(() => unpaid)).mockReturnValue(of({ data: 'ok' }));
    await runInSitniksLane('touch-new-bot', () => service.get('/open-api/chats'));
    const rest = Promise.all(Array.from({ length: 9 }, () => runInSitniksLane('touch-new-bot', () => service.get('/open-api/chats'))));
    await jest.advanceTimersByTimeAsync(5_000);
    expect(httpService.get).toHaveBeenCalledTimes(8);
    await jest.advanceTimersByTimeAsync(6_000);
    await rest;
    expect(httpService.get).toHaveBeenCalledTimes(11);
  });

  it('logs every 429 with the lane it hit', async () => {
    const warn = jest.spyOn((service as unknown as { logger: { warn: (text: string) => void } }).logger, 'warn').mockImplementation(() => undefined);
    httpService.get.mockReturnValueOnce(throwError(() => rateLimited())).mockReturnValue(of({ data: 'ok' }));
    const pending = runInSitniksLane('touch-new-bot', () => service.get('/open-api/chats'));
    await jest.advanceTimersByTimeAsync(2_000);
    await pending;
    expect(warn).toHaveBeenCalledWith('Sitniks 429 for "touch-new-bot" (proxy): GET /open-api/chats, try 1');
  });
});
