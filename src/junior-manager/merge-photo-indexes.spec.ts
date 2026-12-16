import { mergePhotoIndexes, webPhotoUrl } from './merge-photo-indexes';

describe('mergePhotoIndexes', () => {
  it('puts the photoshoot over the work group and the site photos after both', () => {
    const merged = mergePhotoIndexes({
      work: { '9001': [{ n: 1, id: 'w1' }], '2887': [{ n: 1, id: 'w2' }] },
      studio: { '9001': [{ n: 1, id: 's1' }, { n: 2, id: 's2' }] },
      site: { '9001': [{ n: 1001, id: 'https://www.magicbag.ua/a.jpg' }], '124': [{ n: 1001, id: 'https://www.magicbag.ua/b.jpg' }] },
    });

    expect(merged['9001'].map((photo) => photo.id)).toEqual(['s1', 's2', 'https://www.magicbag.ua/a.jpg']);
    expect(merged['2887']).toEqual([{ n: 1, id: 'w2' }]);
    expect(merged['124']).toEqual([{ n: 1001, id: 'https://www.magicbag.ua/b.jpg' }]);
  });
});

describe('webPhotoUrl', () => {
  it('encodes a Cyrillic file name once', () => {
    expect(webPhotoUrl('https://www.magicbag.ua/9001-пикс.jpg')).toBe('https://www.magicbag.ua/9001-%D0%BF%D0%B8%D0%BA%D1%81.jpg');
    expect(webPhotoUrl('https://www.magicbag.ua/9001-%D0%BF.jpg')).toBe('https://www.magicbag.ua/9001-%D0%BF.jpg');
  });
});
