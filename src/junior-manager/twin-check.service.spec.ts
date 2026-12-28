import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { readTwinVerdict, TwinCheckService } from './twin-check.service';

const bag = (key: string, variants: string[]) => ({ key, names: [], colours: variants.map((variant) => ({ variant, available: 1 })), photoIds: [`${key}-photo`], photoTags: [{ colour: 'COFFEE', view: 'front' }] });
const PRODUCTS = [bag('C1166B', ['C1166B COFFEE']), bag('C1025-B', ['C1025B BLACK', 'C1025B COFFEE']), bag('C0835B', ['C0835B COFFEE']), bag('M1476', ['M1476 BLACK'])];
const FOUND = { text: 'Claude визначив модель: C1166B, колір на фото клієнтки: C1166B COFFEE. Збігається.', modelKey: 'C1166B', sure: true };
const IMAGES = [{ mediaType: 'image/jpeg' as const, data: 'AAAA' }];

function build(): TwinCheckService {
  const root = mkdtempSync(join(tmpdir(), 'twins-'));
  mkdirSync(join(root, 'stock'));
  writeFileSync(join(root, 'stock', 'model_twins.json'), JSON.stringify({ C1166B: [{ twin: 'C0835B', note: '' }, { twin: 'C1025-B', note: '' }] }));
  const config = { getGeminiApiKey: () => 'key', getGeminiRecognitionModel: () => 'gemini-4-hydrogen', getBotDataDir: () => root };
  const knowledge = { findProduct: (key: string) => PRODUCTS.find((product) => product.key === key) ?? null, expertPhotoUrl: (id: string) => `https://photo/${id}` };
  return new TwinCheckService(config as never, knowledge as never);
}

function answerWith(text: string): jest.SpyInstance {
  return jest.spyOn(global, 'fetch').mockImplementation(async (url) => (String(url).startsWith('https://photo/')
    ? new Response('jpg', { status: 200, headers: { 'content-type': 'image/jpeg' } })
    : new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text }] } }] }), { status: 200 })));
}

describe('TwinCheckService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('names the twin when the construction is the twin’s, in the same colour', async () => {
    answerWith('Прямий верх з трьох секцій, як у В.\n**В**');
    const result = await build().confirm({ found: FOUND, clientImages: IMAGES });
    expect(result).toEqual(expect.objectContaining({ modelKey: 'C1025-B', sure: true }));
    expect(result.text).toContain('колір на фото клієнтки: C1025B COFFEE.');
  });

  it('keeps the answer when the second look agrees', async () => {
    answerWith('Заокруглений верх.\nА');
    expect(await build().confirm({ found: FOUND, clientImages: IMAGES })).toBe(FOUND);
  });

  it('has the client asked when the two cannot be told apart or the check fails', async () => {
    answerWith('Не видно.\nНЕЯСНО');
    expect(await build().confirm({ found: FOUND, clientImages: IMAGES })).toEqual(expect.objectContaining({ modelKey: 'C1166B', sure: false }));
    jest.restoreAllMocks();
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('network'));
    expect(await build().confirm({ found: FOUND, clientImages: IMAGES })).toEqual(expect.objectContaining({ sure: false }));
  });

  it('costs nothing for a bag without a twin or an unsure answer', async () => {
    const fetchMock = answerWith('А');
    const single = { ...FOUND, modelKey: 'M1476' };
    expect(await build().confirm({ found: single, clientImages: IMAGES })).toBe(single);
    await build().confirm({ found: { ...FOUND, sure: false }, clientImages: IMAGES });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('readTwinVerdict', () => {
  it('reads the last line only', () => {
    expect(readTwinVerdict('Модель Б має шов.\n\nА.')).toBe(0);
    expect(readTwinVerdict('схожа на А')).toBe(-1);
  });
});
