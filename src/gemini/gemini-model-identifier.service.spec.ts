import { GeminiModelIdentifierService } from './gemini-model-identifier.service';

const CONFIG = { getGeminiApiKey: () => 'key', getGeminiRecognitionModel: () => 'gemini-4-hydrogen' };
const PARAMS = {
  question: 'Яку сумку клієнтка показує?',
  transcript: 'КЛІЄНТКА: [фото]',
  clientImages: [{ mediaType: 'image/jpeg' as const, data: 'AAAA' }],
  lookup: jest.fn().mockReturnValue('Модель M1103: шкіра, чорний'),
  previews: jest.fn().mockReturnValue([]),
};

function reply(parts: unknown[]): Response {
  return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 100 } }), { status: 200 });
}

describe('GeminiModelIdentifierService', () => {
  let fetchMock: jest.SpyInstance;
  beforeEach(() => { fetchMock = jest.spyOn(global, 'fetch'); });
  afterEach(() => fetchMock.mockRestore());

  it('searches the stock, then returns the submitted model as a sure identification', async () => {
    fetchMock
      .mockResolvedValueOnce(reply([{ functionCall: { name: 'search_products', args: { query: 'бочонок шкіра' } }, thoughtSignature: 'sig' }]))
      .mockResolvedValueOnce(reply([{ functionCall: { name: 'submit_identification', args: { found: true, modelKey: 'M1103', colour: 'M1103 BLACK', reason: 'клапан' } } }]));
    const service = new GeminiModelIdentifierService(CONFIG as never);

    const result = await service.identify(PARAMS);

    expect(result).toEqual(expect.objectContaining({ modelKey: 'M1103', sure: true }));
    expect(PARAMS.lookup).toHaveBeenCalledWith({ query: 'бочонок шкіра', maxPrice: undefined });
    const second = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    // the model's own turn goes back unchanged (thought signature), then the function response
    expect(second.contents[1].parts[0].thoughtSignature).toBe('sig');
    expect(second.contents[2].parts[0].functionResponse).toEqual({ name: 'search_products', response: { result: 'Модель M1103: шкіра, чорний' } });
  });

  it('throws on an HTTP error so the caller can fall back to Claude', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'quota' }), { status: 429 }));
    const service = new GeminiModelIdentifierService(CONFIG as never);

    await expect(service.identify(PARAMS)).rejects.toThrow('HTTP 429');
  });

  it('throws without a key instead of calling Google', async () => {
    const service = new GeminiModelIdentifierService({ ...CONFIG, getGeminiApiKey: () => null } as never);

    await expect(service.identify(PARAMS)).rejects.toThrow('GEMINI_API_KEY');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
