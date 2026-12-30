import { describeOrder, pickByOrder } from './pick-by-order';

const pick = (text: string, shown = ['A1', 'B2', 'C3']): string => pickByOrder({ text, shown });

describe('pickByOrder', () => {
  it('finds the bag by its place in the last message (rehearsal, 2026-12-30)', () => {
    expect(pick('друга гарна, яка там застібка?')).toBe('B2');
    expect(pick('Перша гарна')).toBe('A1');
    expect(pick('третью покажите')).toBe('C3');
    expect(pick('а остання яка?', ['A1', 'B2'])).toBe('B2');
    expect(pick('третя, остання')).toBe('C3');
    expect(pick('третій гарний, скільки коштує?')).toBe('C3');
  });

  it('is silent when no bag, several bags or a missing one is named', () => {
    expect(pick('покажіть ще')).toBe('');
    expect(pick('перша і друга гарні')).toBe('');
    expect(pick('третя', ['A1', 'B2'])).toBe('');
    expect(pick('друга', [])).toBe('');
  });

  it('does not take the second bag of the discount or a friend for a bag shown', () => {
    expect(pick('а знижка на другу сумку є?')).toBe('');
    expect(pick('це подруга просила')).toBe('');
  });
});

describe('describeOrder', () => {
  it('names the places, and nothing when nothing was shown', () => {
    expect(describeOrder(['A1', 'B2'])).toContain('перша — A1, друга — B2');
    expect(describeOrder([])).toBe('');
  });
});
