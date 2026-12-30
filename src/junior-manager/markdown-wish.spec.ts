import { readMarkdownWish } from './markdown-wish';

describe('readMarkdownWish', () => {
  it('reads that she wants no bag with flaws (2026-12-30)', () => {
    expect(readMarkdownWish('Оса без уцінок немає? / коричнева')).toBe('none');
    expect(readMarkdownWish('хочу не уцінку')).toBe('none');
  });

  it('puts them last until she asks for something cheaper', () => {
    expect(readMarkdownWish('цікавить коричнева')).toBe('last');
    expect(readMarkdownWish('а зі знижкою є?')).toBe('any');
  });

  it('goes by her latest word', () => {
    expect(readMarkdownWish('а з уцінкою що є? / без уцінки')).toBe('any');
  });
});
