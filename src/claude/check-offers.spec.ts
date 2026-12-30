import { describeUnusableOffers } from './check-offers';

const CARDS = 'Ключ моделі: M1103\nЦіна: 1 грн\n\nКлюч моделі: M1103-F';
const lookup = ({ query }: { query: string }): string => (query.toUpperCase().startsWith('M11') ? CARDS : 'Нічого не знайдено в наявності.');
const offer = (article: string, text = 'M11 чорна'): { text: string; article: string; colour: string } => ({ text, article, colour: '' });

describe('describeUnusableOffers', () => {
  it('names the invented articles and gives the bags to choose from (2026-12-30)', () => {
    const correction = describeUnusableOffers({ offers: [offer('X')], lookup });
    expect(correction).toContain('надіслано: X');
    expect(correction).toContain('Ключ моделі: M1103-F');
    expect(describeUnusableOffers({ offers: [offer('M11')], lookup })).toContain('надіслано: M11');
  });

  it('asks for other bags when she has just seen these', () => {
    const correction = describeUnusableOffers({ offers: [offer('m1103')], lookup, offeredModels: 'Ключ моделі: M1103\nЦіна: 1 грн' });
    expect(correction).toContain('Ключ моделі: M1103-F');
    expect(correction).not.toContain('Ключ моделі: M1103\n');
  });

  it('is silent when at least one can be shown, nothing is suggested, or there is nothing else', () => {
    expect(describeUnusableOffers({ offers: [offer('X'), offer('m1103')], lookup })).toBeNull();
    expect(describeUnusableOffers({ offers: [], lookup })).toBeNull();
    expect(describeUnusableOffers({ offers: [offer('M1103')], lookup, offeredModels: CARDS })).toBeNull();
  });
});
