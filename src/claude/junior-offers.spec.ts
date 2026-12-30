import { cleanClientText, parseOffers } from './junior-offers';

const OFFER = { text: 'Шопер — 3600 грн', article: 'C1157H', colour: 'BLACK' };

describe('parseOffers', () => {
  it('reads a list, also when the model sent it as a JSON string', () => {
    expect(parseOffers([OFFER])).toEqual([OFFER]);
    expect(parseOffers(JSON.stringify([OFFER]))).toEqual([OFFER]);
  });

  it('keeps only complete offers and at most six', () => {
    expect(parseOffers([null, 'x', { text: 'без ключа' }, OFFER, OFFER, OFFER, OFFER, OFFER, OFFER, OFFER])).toHaveLength(6);
    expect(parseOffers(undefined)).toEqual([]);
  });

  it('says so when the string is not JSON', () => {
    expect(() => parseOffers('[{')).toThrow('not JSON');
  });

  it('drops a word said twice in a row (2026-12-30)', () => {
    expect(cleanClientText('Клатч з кишенькою спереду спереду 🤎')).toBe('Клатч з кишенькою спереду 🤎');
  });
});
