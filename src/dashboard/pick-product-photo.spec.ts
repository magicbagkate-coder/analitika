import { pickProductPhoto } from './pick-product-photo';

const photos = { M1103: [{ n: 1, id: 'plain' }], 'M1103-BL': [{ n: 1, id: 'coffee-open' }, { n: 2, id: 'coffee-front' }, { n: 3, id: 'wine-side' }, { n: 4, id: 'wrong-model' }], '1881': [{ n: 1001, id: 'https://www.magicbag.ua/фото.jpg' }], '9001': [{ n: 1, id: 'https://www.magicbag.ua/9001-16-navy-grey.jpg' }, { n: 2, id: 'https://www.magicbag.ua/9001-34-grey-brown.jpg' }, { n: 3, id: 'black' }], '6001': [{ n: 1, id: 'untagged' }] };
const tags = {
  M1103: { '1': { c: 'COFFEE', v: 'front' } },
  '9001': { '1': { c: 'GREY/BROWN', v: 'front' }, '2': { c: 'GREY/BROWN', v: 'on_model' }, '3': { c: 'BLACK', v: 'front' } },
  'M1103-BL': { '1': { c: 'COFFEE', v: 'open' }, '2': { c: 'COFFEE', v: 'front' }, '3': { c: 'WINE', v: 'side' }, '4': { c: 'BLACK', v: 'front', m: 'no' } },
};
const pick = (article: string) => pickProductPhoto({ article, photos, tags });

describe('pickProductPhoto', () => {
  it('takes the same colour and the clearest shot, with a small picture and a Drive link', () => {
    expect(pick('M1103-BL COFFEE')).toEqual({ photo: 'https://lh3.googleusercontent.com/d/coffee-front=w200', photo_link: 'https://drive.google.com/file/d/coffee-front/view', colour: 'same' });
    expect(pick('M1103-BL WINE')?.photo_link).toContain('wine-side');
  });

  it('says so when only another colour was shot, and never takes a photo marked as another model', () => {
    expect(pick('M1103-BL BLACK')).toMatchObject({ colour: 'other', photo_link: expect.stringContaining('coffee-front') });
    expect(pick('M1103 L.COFFEE')).toMatchObject({ colour: 'other' });
  });

  it('trusts the variant number in a site file name over a wrong tag, and reads through the «_АКЦІЯ» mark', () => {
    expect(pick('9001-34  GREY/BROWN')).toMatchObject({ colour: 'same', photo_link: expect.stringContaining('9001-34-grey-brown') });
    expect(pick('9001-34')).toMatchObject({ colour: 'same', photo_link: expect.stringContaining('9001-34-grey-brown') });
    expect(pick('9001-01 BLACK_АКЦІЯ')).toMatchObject({ colour: 'same', photo_link: expect.stringContaining('black') });
  });

  it('does not claim a colour for photos nobody has tagged', () => {
    expect(pick('6001 BLACK')).toMatchObject({ colour: 'unknown' });
  });

  it('takes any colour for a bare model, a shop-site photo as it is, and nothing for an unknown model', () => {
    expect(pick('M1103-BL')).toMatchObject({ colour: 'same' });
    expect(pick('1881-05 BLACK')?.photo).toBe('https://www.magicbag.ua/%D1%84%D0%BE%D1%82%D0%BE.jpg');
    expect(pick('Q9999 BLACK')).toBeNull();
  });
});
