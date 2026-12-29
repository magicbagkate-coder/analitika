import { describeKnownFacts } from './known-facts';

describe('describeKnownFacts', () => {
  it('reminds what she said in the first message and what was asked (owner, 2026-12-29)', () => {
    const note = describeKnownFacts({ client: 'Друга не погана, а можливо є знижка? / Вітаю, під на кожен день чорна є? Щоб папка влізла?', shop: ['Яка Вам ближче? 🌸', 'Показую найзручніші.'], hasPhoto: false });

    expect(note).toContain('— колір: «Вітаю, під на кожен день чорна є? Щоб папка влізла?»');
    expect(note).toContain('— для чого: «Вітаю, під на кожен день');
    expect(note).toContain('— що сподобалось: «Друга не погана');
    expect(note).toContain('ТИ ВЖЕ ПИТАЛА (вдруге тими самими словами не питай): «Яка Вам ближче?»');
  });

  it('takes her newest word about the same thing', () => {
    expect(describeKnownFacts({ client: 'краще бежеву / чорна є?', shop: [], hasPhoto: false })).toContain('— колір: «краще бежеву»');
  });

  it('is empty when there is nothing to remember', () => {
    expect(describeKnownFacts({ client: 'Вітаю', shop: [], hasPhoto: false })).toBe('');
  });
});
