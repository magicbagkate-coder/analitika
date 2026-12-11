import type Anthropic from '@anthropic-ai/sdk';

import { PHOTOS_TOOL, runGoodsTool } from '../claude/junior-goods-tools';

const previews = [
  { source: { type: 'url' as const, url: 'u1' }, colour: 'BLACK', view: 'front' },
  { source: { type: 'url' as const, url: 'u2' }, colour: 'OTHER', view: 'front' },
  { source: { type: 'url' as const, url: 'u3' }, colour: 'BLACK', view: 'open', sameModel: 'yes' },
  { source: { type: 'url' as const, url: 'u4' }, colour: 'COFFEE', view: 'open', sameModel: 'yes' },
  { source: { type: 'url' as const, url: 'u5' } },
  { source: { type: 'url' as const, url: 'u6' }, colour: 'COFFEE', view: 'open', sameModel: 'no' },
];
const call = (input: object): Anthropic.ToolUseBlock => ({ type: 'tool_use', id: 't', name: PHOTOS_TOOL, input, caller: { type: 'direct' } });
const access = { lookup: () => '', previews: () => previews };
const labels = (result: ReturnType<typeof runGoodsTool>): string[] => (Array.isArray(result) ? result.flatMap((block) => (block.type === 'text' && block.text.startsWith('Фото') ? [block.text] : [])) : []);

describe('view_photos', () => {
  it('shows only the open shots of one colour when asked', () => {
    expect(labels(runGoodsTool(call({ article: 'X', colour: 'black', view: 'open' }), access))).toEqual(['Фото 3 (колір BLACK, вид open):']);
  });

  it('shows the inside shots of every colour when only the view is given', () => {
    expect(labels(runGoodsTool(call({ article: 'X', view: 'open' }), access))).toEqual(['Фото 3 (колір BLACK, вид open):', 'Фото 4 (колір COFFEE, вид open):']);
  });

  it('never shows an open-bag shot the strong model did not confirm (another model\x27s photo in the album)', () => {
    expect(labels(runGoodsTool(call({ article: 'X', colour: 'COFFEE', view: 'open' }), access))).toEqual(['Фото 4 (колір COFFEE, вид open):']);
  });

  it('keeps the original numbers and shows untagged photos plainly without a filter', () => {
    expect(labels(runGoodsTool(call({ article: 'X', fromNumber: 4 }), access))).toEqual(['Фото 4 (колір COFFEE, вид open):', 'Фото 5:']);
  });

  it('says so when nothing fits, instead of showing other photos', () => {
    expect(runGoodsTool(call({ article: 'X', colour: 'RED' }), access)).toContain('немає');
  });
});
