import { MistralJuniorManagerService } from './mistral-junior-manager.service';

const CONFIG = { getMistralApiKey: () => 'key', getMistralReplyModel: () => 'deepseek-v4-1-flash-1017' };
const PARAMS = {
  identification: '', similarReplies: '', transcript: 'КЛІЄНТКА: Ціна?', greetingSent: false, knownModel: 'Модель M1103', playbooks: [],
  clientImages: [], lookup: jest.fn().mockReturnValue('M1103: 3800 грн'), previews: jest.fn().mockReturnValue([]), escalations: { identify: jest.fn() },
};

function answer(toolCalls: unknown[]): Response {
  return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '', tool_calls: toolCalls } }], usage: { prompt_tokens: 8000, completion_tokens: 60 } }), { status: 200 });
}

describe('MistralJuniorManagerService', () => {
  let fetchMock: jest.SpyInstance;
  beforeEach(() => { fetchMock = jest.spyOn(global, 'fetch'); });
  afterEach(() => fetchMock.mockRestore());

  it('runs the stock search as a tool result, then returns the checked reply', async () => {
    const replyArgs = { text: 'Ціна 3800 грн 🌸', modelKey: 'M1103', photosArticle: '', photoNumbers: '', sendOrderForm: false, handoff: 'none', handoffReason: '' };
    fetchMock
      .mockResolvedValueOnce(answer([{ id: 'c1', function: { name: 'search_products', arguments: '{"query":"M1103"}' } }]))
      .mockResolvedValueOnce(answer([{ id: 'c2', function: { name: 'send_reply', arguments: JSON.stringify(replyArgs) } }]));
    const service = new MistralJuniorManagerService(CONFIG as never);

    const reply = await service.replyToClient(PARAMS);

    expect(reply.text).toBe('Ціна 3800 грн 🌸');
    const second = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(second.tool_choice).toBe('any');
    expect(second.messages[3]).toEqual({ role: 'tool', tool_call_id: 'c1', name: 'search_products', content: 'M1103: 3800 грн' });
  });

  it('asks once more when she suggests a bag that does not exist (2026-12-30)', async () => {
    const reply = (article: string): unknown => ({ id: article, function: { name: 'send_reply', arguments: JSON.stringify({ text: 'Ось 🌸', offers: [{ text: 'Чорна сумочка', article, colour: 'BLACK' }] }) } });
    fetchMock.mockResolvedValueOnce(answer([reply('X')])).mockResolvedValueOnce(answer([reply('M1103')]));
    const lookup = ({ query }: { query: string }): string => (/M1103|Чорна/.test(query) ? 'Ключ моделі: M1103' : 'Нічого не знайдено в наявності.');

    const written = await new MistralJuniorManagerService(CONFIG as never).replyToClient({ ...PARAMS, lookup });

    expect(written.offers).toEqual([expect.objectContaining({ article: 'M1103' })]);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body as string).messages[3].content).toContain('ПОМИЛКА');
  });

  it('throws on an HTTP error so Claude can take the turn', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 503 }));

    await expect(new MistralJuniorManagerService(CONFIG as never).replyToClient(PARAMS)).rejects.toThrow('HTTP 503');
  });
});
