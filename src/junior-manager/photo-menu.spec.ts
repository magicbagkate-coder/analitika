import type { Product } from './shop-data.types';

import { colourWord, formatPhotoMenu, sameColour } from './photo-menu';

const product = (overrides: Partial<Product>): Product => ({ key: 'L6137-F', title: '', names: [], price: 2360, size: null, colours: [], photoIds: [], ...overrides });

describe('formatPhotoMenu', () => {
  it('lists the front shots first for every colour in stock and only confirmed open-bag shots', () => {
    const menu = formatPhotoMenu(
      product({
        colours: [{ variant: 'L6137-F BLACK', available: 3 }, { variant: 'L6137-F D.APRICOT', available: 1 }],
        photoIds: ['a', 'b', 'c', 'd', 'e', 'f'],
        photoTags: [
          { colour: 'BLACK', view: 'on_model' },
          { colour: 'BLACK', view: 'front' },
          { colour: 'OTHER', view: 'front' },
          { colour: 'D.APRICOT', view: 'side' },
          { colour: 'BLACK', view: 'open', sameModel: 'yes' },
          { colour: 'COFFEE', view: 'open', sameModel: 'no' },
        ],
      }),
    );
    expect(menu).toContain('BLACK — 2, 1');
    expect(menu).toContain('D.APRICOT — 4');
    expect(menu).toContain('всередині (однакова в усіх кольорах) — 5 (BLACK)');
    expect(menu).not.toContain('6 (COFFEE)');
  });

  it('says plainly when a colour in stock has no photo', () => {
    const menu = formatPhotoMenu(product({ colours: [{ variant: 'L6137-F D.GREY', available: 12 }], photoIds: ['a'], photoTags: [{ colour: 'COFFEE', view: 'front' }] }));
    expect(menu).toContain('D.GREY — без фото');
  });

  it('matches a markdown variant to the colour tag', () => {
    const menu = formatPhotoMenu(product({ key: 'CM6428', colours: [{ variant: 'CM6428 IVORY_УЦІНКА', available: 1 }], photoIds: ['a'], photoTags: [{ colour: 'IVORY', view: 'front' }] }));
    expect(menu).toContain('IVORY_УЦІНКА — 1');
  });

  it('tells there is nothing to send when the model has no catalogue photo', () => {
    expect(formatPhotoMenu(product({}))).toContain('жодного');
  });
});

describe('colours of a family photo key', () => {
  it('finds the photos of 9001-01 BLACK_АКЦІЯ under the key 9001', () => {
    const menu = formatPhotoMenu(product({ key: '9001', colours: [{ variant: '9001-01 BLACK_АКЦІЯ', available: 4 }], photoIds: ['a', 'b'], photoTags: [{ colour: 'BORDO', view: 'front' }, { colour: 'BLACK', view: 'on_model' }] }));

    expect(menu).toContain('BLACK_АКЦІЯ — 2');
  });

  it('reads the colour word and compares colours whatever the prefix', () => {
    expect(colourWord('9001-01 BLACK_АКЦІЯ')).toBe('BLACK_АКЦІЯ');
    expect(colourWord('L6137-F D.APRICOT')).toBe('D.APRICOT');
    expect(colourWord('D.APRICOT')).toBe('D.APRICOT');
    expect(sameColour('BLACK', '9001-01 BLACK_АКЦІЯ')).toBe(true);
    expect(sameColour('BLACK', 'D.BLACK')).toBe(false);
  });
});
