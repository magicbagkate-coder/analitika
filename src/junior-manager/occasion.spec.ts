import { isFestive } from './occasion';

describe('isFestive', () => {
  it.each(['на корпоратив', 'мені на свято', 'сумка на весілля', 'клатч на вечір', 'нужна вечерняя сумочка', 'на день народження подруги', 'щось святкове'])('sees a party: %s', (text) => {
    expect(isFestive(text)).toBe(true);
  });

  it.each(['напишу ввечері', 'сумка на роботу', 'на кожен день', 'вечером отвечу'])('sees none: %s', (text) => {
    expect(isFestive(text)).toBe(false);
  });
});
