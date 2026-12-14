import { estimateGeminiCostUsd } from './gemini-usage-cost';
import { toGeminiParts } from './goods-result-parts';

describe('toGeminiParts', () => {
  let fetchMock: jest.SpyInstance;
  beforeEach(() => { fetchMock = jest.spyOn(global, 'fetch'); });
  afterEach(() => fetchMock.mockRestore());

  it('keeps a text result as one text part', async () => {
    expect(await toGeminiParts('Нічого не знайдено')).toEqual([{ text: 'Нічого не знайдено' }]);
  });

  it('downloads a catalogue photo into inline data and keeps base64 arrival photos as they are', async () => {
    fetchMock.mockResolvedValueOnce(new Response(Buffer.from('jpg'), { status: 200, headers: { 'content-type': 'image/jpeg' } }));
    const parts = await toGeminiParts([
      { type: 'text', text: 'Фото 1:' },
      { type: 'image', source: { type: 'url', url: 'https://lh3.googleusercontent.com/d/x=w500' } },
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'UE5H' } },
    ]);

    expect(parts).toEqual([
      { text: 'Фото 1:' },
      { inline_data: { mime_type: 'image/jpeg', data: Buffer.from('jpg').toString('base64') } },
      { inline_data: { mime_type: 'image/png', data: 'UE5H' } },
    ]);
  });

  it('replaces a photo that cannot be loaded with a note instead of failing', async () => {
    fetchMock.mockRejectedValueOnce(new Error('timeout'));

    expect(await toGeminiParts([{ type: 'image', source: { type: 'url', url: 'https://x/y' } }])).toEqual([{ text: '(фото недоступне)' }]);
  });
});

describe('estimateGeminiCostUsd', () => {
  it('prices fresh input, cached input and output with thinking at the model rates', () => {
    const usd = estimateGeminiCostUsd({ model: 'gemini-4-hydrogen', usage: { promptTokenCount: 11_000, cachedContentTokenCount: 1_000, candidatesTokenCount: 200, thoughtsTokenCount: 800 } });

    expect(usd).toBeCloseTo((10_000 * 1.5 + 1_000 * 0.075 + 1_000 * 7.5) / 1_000_000, 8);
  });
});
