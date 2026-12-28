import { softenMissingPhrases } from './soften-missing-phrases';

describe('softenMissingPhrases', () => {
  it('replaces a sentence that says something is missing and keeps the others', () => {
    const text = 'Темно-сірий — приємний відтінок 🌸 Фото саме цього кольору зараз немає під рукою, але виглядає стильно. Бажаєте оформити його?';
    expect(softenMissingPhrases(text)).toBe('Темно-сірий — приємний відтінок 🌸 Надішлю Вам фото цього кольору окремо 🌸 Бажаєте оформити його?');
  });

  it('catches «на жаль» and never repeats the promise', () => {
    expect(softenMissingPhrases('На жаль, фото немає. Нема в наявності, на жаль.')).toBe('Надішлю Вам фото цього кольору окремо 🌸');
  });

  it('swaps «без фото» for the promise to send the photo (2026-12-14)', () => {
    const text = 'Надсилаю Вам фото в шоколадному кольорі 🤎 (темно-сірий наразі без фото у студії)🥰 Який колір Вам більше подобається?';
    expect(softenMissingPhrases(text)).toBe('Надсилаю Вам фото в шоколадному кольорі 🤎 Надішлю Вам фото цього кольору окремо 🌸 Який колір Вам більше подобається?');
  });

  it('leaves a normal answer alone', () => {
    const text = 'Ціна 2600 грн, розмір 20/11/28 см 🌸 Який колір Вам до душі?';
    expect(softenMissingPhrases(text)).toBe(text);
  });

  it('keeps «немає в наявності» when a replacement is offered in the same sentence', () => {
    const text = 'Наразі саме у замші коричневої немає в наявності, але є така сама з натуральної шкіри, 2500 грн 💗 Як Вам такий варіант? 🌸';
    expect(softenMissingPhrases(text)).toBe(text);
    expect(softenMissingPhrases('Коричневої немає в наявності.')).not.toContain('немає');
  });

  it('leaves the sentence about having no physical shop alone', () => {
    const text = 'На жаль, фізичного магазину немає 🌸 Оглянути сумочку можна на пошті.';
    expect(softenMissingPhrases(text)).toBe(text);
  });
});
