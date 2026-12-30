import { sayOneTexture } from './one-texture';

describe('sayOneTexture', () => {
  it('does not call one leather both smooth and grained (2026-12-30)', () => {
    expect(sayOneTexture("Рюкзак, м'яка гладка шкіра із зернистою фактурою 🤎")).toBe("Рюкзак, м'яка шкіра із зернистою фактурою 🤎");
    expect(sayOneTexture('Шопер із м’якої гладкої шкіри з зернистою фактурою')).toBe('Шопер із м’якої шкіри з зернистою фактурою');
    expect(sayOneTexture('Зерниста, гладка шкіра')).toBe('Зерниста шкіра');
  });

  it('keeps a texture that stands alone', () => {
    expect(sayOneTexture('Гладка глянцева шкіра, клапан на замочку')).toBe('Гладка глянцева шкіра, клапан на замочку');
  });
});
