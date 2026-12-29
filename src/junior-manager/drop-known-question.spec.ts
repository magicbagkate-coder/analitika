import type { JuniorReply } from '../claude/junior-reply-shared';

import { dropKnownQuestion } from './drop-known-question';

const REPLY: JuniorReply = { text: '', modelKey: 'Y2784-P', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
const ASKED = 'Друга не погана, а можливо є знижка? / Вітаю, під на кожен день чорна є? Щоб папка влізла?';
const answer = (text: string, clientText = ASKED, shopTexts: string[] = []): string => dropKnownQuestion({ reply: { ...REPLY, text }, clientText, lastClientText: clientText.split(' / ')[0], shopTexts, bagKnown: true }).text;

describe('dropKnownQuestion', () => {
  it('does not ask for the colour she has already named (owner, 2026-12-29)', () => {
    expect(answer('Знижки немає 🌸 Який колір Вам до душі: чорний чи шоколадний?')).toBe('Знижки немає 🌸 Вам підходить такий варіант? 🌸');
    expect(answer('Знижки немає 🌸 Який колір Вам ближче?')).toBe('Знижки немає 🌸 Вам підходить такий варіант? 🌸');
  });

  it('does not ask again about the inches or the size', () => {
    expect(answer('Є чорна 🖤 На скільки дюймів у Вас ноутбук?', 'чорна / ноутбук 15,6')).toBe('Є чорна 🖤 Вам підходить такий варіант? 🌸');
    expect(answer('Гарний вибір 🌸 Який розмір зручніший: невеличка чи містка?')).toBe('Гарний вибір 🌸 Вам підходить такий варіант? 🌸');
    expect(answer('Ширина 22 см 🌸 Як Вам такий розмір?')).toBe('Ширина 22 см 🌸 Як Вам такий розмір?');
  });

  it('does not ask how she likes a bag she has just praised, and offers the next step once', () => {
    const text = 'Доставка зазвичай 1-2 дні 🌸 Як Вам ця модель? 💗';
    expect(answer(text, 'а доставка скільки? / перша гарна')).toBe('Доставка зазвичай 1-2 дні 🌸 Вам підходить такий варіант? 🌸');
    expect(answer(text, 'а доставка скільки? / перша гарна', ['Вам підходить такий варіант? 🌸'])).toBe('Доставка зазвичай 1-2 дні 🌸');
    expect(answer(text, 'а доставка скільки? / є сумки?')).toBe(text);
  });

  it('asks about the size while no bag is discussed yet', () => {
    const asked = dropKnownQuestion({ reply: { ...REPLY, modelKey: '', text: 'Який колір Вам до душі? 🌸' }, clientText: 'Вітаю, що є в чорному?', lastClientText: 'Вітаю, що є в чорному?', shopTexts: [], bagKnown: false });
    expect(asked.text).toBe('Підберу для Вас 🌸 Який розмір Вам зручніше: невеличка через плече чи містка, щоб вміщались документи А4?');
  });

  it('asks when the colour is still open', () => {
    const text = 'Є в чорному та шоколадному. Який колір Вам до душі: чорний чи шоколадний?';
    ['є знижка? / Вітаю, є Y2784-P?', 'є знижка? / чорна чи шоколадна, не знаю', 'а які ще кольори є? / чорна є?', 'є знижка? / не чорну'].forEach((clientText) => expect(answer(text, clientText)).toBe(text));
  });

  it('asks when her colour is sold out, or about something else', () => {
    ['Чорної вже немає. Який колір Вам ближче: бежевий чи шоколадний?', 'Є бежева і кавова. Вам ближче бежева чи кавова?', 'Як Вам чорна?'].forEach((text) => expect(answer(text)).toBe(text));
  });
});
