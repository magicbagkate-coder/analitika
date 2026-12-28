import { matchArrivalPhotos } from './match-arrival-photos';

describe('matchArrivalPhotos', () => {
  const files = ['Y9091-2-d.apricot-black-d.grey_p1.jpg', 'Y9091-2-coffee_p1.jpg', 'Y9091-BL-black-d.wine-coffee_p1.jpg', '0910-black_p1.jpg', 'M1103-1Р-wine_p1.jpg'];

  it('finds the files whose name starts with the model, nothing else', () => {
    expect(matchArrivalPhotos({ files, modelKeys: ['Y9091-2', 'Y9091-BL'] })).toEqual({ 'Y9091-2': ['Y9091-2-d.apricot-black-d.grey_p1.jpg', 'Y9091-2-coffee_p1.jpg'], 'Y9091-BL': ['Y9091-BL-black-d.wine-coffee_p1.jpg'] });
  });

  it('reads Cyrillic lookalike letters in a file name as Latin', () => {
    expect(matchArrivalPhotos({ files, modelKeys: ['M1103-1P'] })).toEqual({ 'M1103-1P': ['M1103-1Р-wine_p1.jpg'] });
  });

  it('does not mix an article with its letter versions (Y9091-black was taken for Y9091-BL, 2026-12-28)', () => {
    const mixed = ['Y9091-black-coffee_p1.jpg', 'Y9091-BL-black_p1.jpg', '1881-46-grey blue_p1.jpg'];
    expect(matchArrivalPhotos({ files: mixed, modelKeys: ['Y9091', 'Y9091-BL', '1881'] })).toEqual({ Y9091: ['Y9091-black-coffee_p1.jpg'], 'Y9091-BL': ['Y9091-BL-black_p1.jpg'], 1881: ['1881-46-grey blue_p1.jpg'] });
    expect(matchArrivalPhotos({ files: mixed, modelKeys: ['Y9091'] })).toEqual({ Y9091: ['Y9091-black-coffee_p1.jpg'] });
  });

  it('ignores models whose key is too short to match safely', () => {
    expect(matchArrivalPhotos({ files, modelKeys: ['091'] })).toEqual({});
  });
});
