import { writeNewBotTouchText } from './new-bot-touch-text';

// 11:00 Kyiv on a winter day.
const MORNING = new Date('2026-12-03T09:00:00Z');
const write = (priceText: string): string | null => writeNewBotTouchText({ priceText, now: MORNING });

describe('writeNewBotTouchText', () => {
  it('keeps the owner wording for a leather bag', () => {
    expect(write('Вітаю💛 Гарний вибір! Сумочка з натуральної шкіри. Вартість 2600 грн. Надіслати більш детальні фото?')).toBe(
      'Добрий день 🤍 Ви цікавились ціною на сумку з натуральної шкіри. Підкажіть, будь ласка, вона Вам підходить, чи підібрати схожу модель в іншому бюджеті або розмірі?',
    );
  });

  it('calls a backpack a backpack', () => {
    expect(write('Вітаю💛 Рюкзак з натуральної шкіри. Вартість - 3100 грн. Надіслати більше фото?')).toContain('ціною на рюкзак з натуральної шкіри. Підкажіть, будь ласка, він Вам підходить');
  });

  it('names a wallet, a clutch and a belt bag', () => {
    expect(write('Вітаю💛 Гарний вибір! Гаманець з натуральної шкіри. Вартість 1200 грн.')).toContain('на гаманець з натуральної шкіри. Підкажіть, будь ласка, він');
    expect(write('Вітаю💛 Гарний вибір! Клатч з натуральної замші. Вартість 1500 грн.')).toContain('на клатч з натуральної замші');
    expect(write('Стильна та універсальна бананка 🤎 Вартість 900 грн')).toContain('на бананку. Підкажіть, будь ласка, вона');
  });

  it('takes "модель" when the bot says so, and the suede', () => {
    expect(write('Вітаю💛 Гарний вибір! Модель виконана з натуральної замші. Вартість 2400 грн.')).toContain('на модель з натуральної замші. Підкажіть, будь ласка, вона Вам підходить, чи підібрати схожу в іншому');
  });

  it('names mixed leather and suede, and textile', () => {
    expect(write('Вітаю💛 Гарний вибір! Сумка із натуральної шкіри та замші. Вартість 2800 грн.')).toContain('на сумку з натуральної шкіри та замші');
    expect(write('Вітаю💛 Гарний вибір! Cумка водовідштовхувального текстилю. Вартість 1900 грн .')).toContain('на сумку з водовідштовхувального текстилю');
  });

  it('asks about the models when the price names several', () => {
    expect(write('Вітаю💛 Гарний вибір! Сумки з натуральної шкіри. Вартість моделей: Модель 1 - 2600 грн; Модель 2 - 2900 грн')).toBe(
      'Добрий день 🤍 Ви цікавились ціною на сумки з натуральної шкіри. Підкажіть, будь ласка, якась із моделей Вам підійшла, чи підібрати схожу в іншому бюджеті або розмірі?',
    );
  });

  it('leaves the client alone when the message does not say what it was', () => {
    expect(write('❤️🌺Вітаю Мене звати Аліна Я менеджер компанії Magicbagukraine Буду рада допомогти Вам🥰 Вартість 2600 грн')).toBeNull();
  });

  it('says good evening in the evening', () => {
    expect(writeNewBotTouchText({ priceText: 'Сумка з натуральної шкіри. Вартість 2600 грн', now: new Date('2026-12-03T17:00:00Z') })).toMatch(/^Добрий вечір/);
  });
});
