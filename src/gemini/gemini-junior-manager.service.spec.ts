import { GeminiJuniorManagerService } from './gemini-junior-manager.service';

const CONFIG = { getGeminiApiKey: () => 'key', getGeminiReplyModel: () => 'gemini-3.5-flash-lite' };
const PARAMS = {
  identification: '',
  similarReplies: '',
  transcript: 'КЛІЄНТКА: Які є кольори?',
  greetingSent: false,
  knownModel: 'Модель M1103: чорний, шоколад',
  playbooks: [],
  clientImages: [],
  lookup: jest.fn().mockReturnValue('Модель M1103: чорний, шоколад, 3800 грн'),
  previews: jest.fn().mockReturnValue([]),
  escalations: { identify: jest.fn() },
};
const REPLY_ARGS = { text: 'Є чорний і шоколадний 🤎 Який Вам до душі?', modelKey: 'M1103', photosArticle: 'M1103', photoNumbers: '1, 4', sendOrderForm: false, handoff: 'none', handoffReason: '' };

function answer(parts: unknown[]): Response {
  return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts } }], usageMetadata: { promptTokenCount: 9000, candidatesTokenCount: 80 } }), { status: 200 });
}

describe('GeminiJuniorManagerService', () => {
  let fetchMock: jest.SpyInstance;
  beforeEach(() => { fetchMock = jest.spyOn(global, 'fetch'); });
  afterEach(() => fetchMock.mockRestore());

  it('forces a tool call, runs the stock search, then returns the checked reply', async () => {
    fetchMock
      .mockResolvedValueOnce(answer([{ functionCall: { name: 'search_products', args: { query: 'M1103' } } }]))
      .mockResolvedValueOnce(answer([{ functionCall: { name: 'send_reply', args: REPLY_ARGS } }]));
    const service = new GeminiJuniorManagerService(CONFIG as never);

    const reply = await service.replyToClient(PARAMS);

    expect(reply).toEqual(expect.objectContaining({ text: REPLY_ARGS.text, photosArticle: 'M1103', photoNumbers: [1, 4], handoff: 'none' }));
    const first = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(first.toolConfig).toEqual({ functionCallingConfig: { mode: 'ANY' } });
    expect(first.systemInstruction.parts).toHaveLength(2);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body as string).contents[2].parts[0].functionResponse.response.result).toContain('3800 грн');
  });

  it('throws when Gemini answers with an error, so Claude can take the turn', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 500 }));
    const service = new GeminiJuniorManagerService(CONFIG as never);

    await expect(service.replyToClient(PARAMS)).rejects.toThrow('HTTP 500');
  });
});
