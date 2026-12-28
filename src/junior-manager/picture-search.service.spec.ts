import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { packVector, vectorLine } from './photo-vectors';
import { PictureSearchService } from './picture-search.service';

const SIZE = 768;
const vectorOf = (position: number): number[] => Array.from({ length: SIZE }, (_, index) => (index === position ? 1 : 0));
const PRODUCT = { key: 'M1476', names: ['BALINA бочонок'], size: '14/9/24 см', colours: [{ variant: 'M1476 COFFEE', available: 17 }], photoIds: ['open'] };
const IMAGE = { mediaType: 'image/jpeg' as const, data: 'AAAA' };

function build(): PictureSearchService {
  const root = mkdtempSync(join(tmpdir(), 'vectors-'));
  mkdirSync(join(root, 'stock'));
  writeFileSync(join(root, 'stock', 'photo_vectors.jsonl'), `${vectorLine('open', packVector(vectorOf(0)))}\n`);
  writeFileSync(join(root, 'stock', 'model_twins.json'), JSON.stringify({ M1476: [{ twin: 'S6770', note: 'Не плутай з S6770: інший замок' }] }));
  const knowledge = { getData: () => ({ products: [PRODUCT] }), previewUrl: (id: string) => `https://photo/${id}`, readArrivalPhoto: () => null };
  return new PictureSearchService({ getGeminiApiKey: () => 'key', getBotDataDir: () => root } as never, knowledge as never);
}

describe('PictureSearchService', () => {
  let fetchMock: jest.SpyInstance;
  beforeEach(() => { fetchMock = jest.spyOn(global, 'fetch'); });
  afterEach(() => fetchMock.mockRestore());

  it('gives the recogniser the closest bag with its photo', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ embedding: { values: vectorOf(0) } }), { status: 200 }));

    const blocks = await build().findCandidates([IMAGE]);

    expect(blocks[0]).toEqual({ type: 'text', text: expect.stringContaining('модель M1476 (BALINA бочонок), розмір 14/9/24 см') });
    expect(blocks[1]).toEqual({ type: 'image', source: { type: 'url', url: 'https://photo/open' } });
    expect(blocks[2]).toEqual({ type: 'text', text: 'Не плутай з S6770: інший замок' });
  });

  it('lets recognition go on by words when the search fails', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'bad' }), { status: 400 }));

    expect(await build().findCandidates([IMAGE])).toEqual([]);
  });
});
