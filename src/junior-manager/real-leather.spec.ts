import { sayRealLeather } from './real-leather';

const NAMES = ['BALINA шопер 2 карм попереду ламана шкіра Y3073-BL D.WINE'];
const say = (text: string, names = NAMES): string => sayRealLeather({ text, names });

describe('sayRealLeather', () => {
  it('does not make a leather bag sound like a fake one (2026-12-29)', () => {
    expect(say('Шоколадний шопер з фактурою під шкіру, дві довгі ручки')).toBe('Шоколадний шопер з натуральної шкіри, дві довгі ручки');
    expect(say('Гладка шкіра або еко-шкіра з легким глянцем')).toBe('Гладка шкіра з легким глянцем');
    expect(say('сумка із шкірозамінника')).toBe('сумка із шкіри');
  });

  it('keeps the embossing and the bags that are not leather in 1С', () => {
    expect(say('Клатч із тисненням під шкіру крокодила')).toBe('Клатч із тисненням під шкіру крокодила');
    expect(say('гладка еко-шкіра', ['ALEX MIA клатч чорний CD-9712 BLACK'])).toBe('гладка еко-шкіра');
  });
});
