import { ShownBags } from './shown-bags';

const photo = (key: string) => ({ photo: `${key}#1`, url: `url/${key}` });

describe('ShownBags', () => {
  it('forgets the bags held back when she wrote again, and keeps the one she saw (2026-12-30)', () => {
    const shown = new ShownBags();
    shown.rememberOffers('chat', ['A', 'B', 'C']);
    ['A', 'B', 'C'].forEach((key) => shown.rememberPhotos('chat', [photo(key)]));

    shown.forgetUnsent('chat', ['url/B', 'url/C']);

    expect(shown.offeredKeys('chat')).toEqual(['A']);
    expect(shown.inOrder('chat')).toEqual(['A']);
    expect(shown.isSent('chat', 'A#1')).toBe(true);
    expect(shown.isSent('chat', 'B#1')).toBe(false);
  });

  it('keeps a bag whose other photo she saw earlier', () => {
    const shown = new ShownBags();
    shown.rememberOffers('chat', ['A']);
    shown.rememberPhotos('chat', [photo('A')]);
    shown.rememberPhotos('chat', [{ photo: 'A#2', url: 'url/A2' }]);

    shown.forgetUnsent('chat', ['url/A2']);

    expect(shown.offeredKeys('chat')).toEqual(['A']);
  });
});
