import { softenMissingPhrases } from './soften-missing-phrases';

describe('softenMissingPhrases', () => {
  it('replaces a sentence that says something is missing and keeps the others', () => {
    const text = 'Темно-сірий — приємний відтінок 🌸 Фото саме цього кольору зараз немає під рукою, але виглядає стильно. Бажаєте оформити його?';
    expect(softenMissingPhrases(text)).toBe('Темно-сірий — приємний відтінок 🌸 Надішлю Вам фото цього кольору окремо 🌸 Бажаєте оформити його?');
  });

  it('catches «на жаль» and never repeats the promise', () => {
    expect(softenMissingPhrases('На жаль, фото немає. Нема в наявності, на жаль.')).toBe('Надішлю Вам фото цього кольору окремо 🌸');
  });

  it('leaves a normal answer alone', () => {
    const text = 'Ціна 2600 грн, розмір 20/11/28 см 🌸 Який колір Вам до душі?';
    expect(softenMissingPhrases(text)).toBe(text);
  });
});
