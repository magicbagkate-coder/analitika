import { modelsOf, parseReturns } from './parse-returns';
import { reasonGroup } from './return-reasons';
import { summarizeReturns } from './returns-summary';

const HEADER = ['Дата обращения', 'Номер заказа в СРМ/таблице', 'Статус заявки', 'Статус обращения', 'Менеджер продажи', 'ФИО клиента', 'Артикул сумки', 'Стоимость покупки', 'Статус ВИП', 'Постояный клиент?', 'Дата покупки', 'Причина '];
const row = (date: string, kind: string, article: string, reason: string, manager = 'Наташа'): string[] => [date, '1', 'Выполнено', kind, manager, 'Клієнт Тест', article, 'грн.2 950,00', 'FALSE', 'нет', '01.12.2026', reason];

describe('modelsOf', () => {
  it('finds every model code and skips 1С codes', () => {
    expect(modelsOf('M1103-BL WINE, Y2116F COFFEE')).toEqual(['M1103-BL', 'Y2116F']);
    expect(modelsOf('MAGIC BAG бочонок SJ189 BROWN - 0C-00037302 - SJ189 BROWN')).toEqual(['SJ189']);
    expect(modelsOf('0921.286 BROWN Раса , бочонок')).toEqual(['0921.286']);
  });
});

describe('reasonGroup', () => {
  it('puts the reason into the first matching group', () => {
    expect(reasonGroup('сумка виявилася дуже мала, в рекламі виглядала значно більшою')).toBe('Размер (мала, велика)');
    expect(reasonGroup('Колір не відповідає фото, темний')).toBe('Цвет');
    expect(reasonGroup('сумка всередині фарбує руки')).toBe('Брак, качество');
    expect(reasonGroup('помилка в артикулі(менеджер)')).toBe('Ошибка магазина (не тот товар, артикул)');
    expect(reasonGroup('систематично не забирає сумки')).toBe('Не забрала, без ответа');
    expect(reasonGroup('не сподобалась')).toBe('Не понравилась, передумала');
    expect(reasonGroup('Отправили не ту модель, склад,')).toBe('Ошибка магазина (не тот товар, артикул)');
    expect(reasonGroup('не сподобалось, що довгі ручки були складені')).toBe('Ручки, ремешок');
    expect(reasonGroup('немає відповіді')).toBe('Не забрала, без ответа');
    expect(reasonGroup('для мене виявилася занадто мініатюрна')).toBe('Размер (мала, велика)');
    expect(reasonGroup('не зручна застібка')).toBe('Неудобная, застёжка, молния');
    expect(reasonGroup('знайшла дешевше')).toBe('Не понравилась, передумала');
    expect(reasonGroup('не підійшов розмір')).toBe('Размер (мала, велика)');
    expect(reasonGroup('якість низька, шви нерівні')).toBe('Брак, качество');
    expect(reasonGroup('був слід клею на сумці')).toBe('Брак, качество');
    expect(reasonGroup('')).toBe('Не указана');
  });
});

describe('parseReturns and summarizeReturns', () => {
  it('reads requests without client data and counts the week, the reasons and the models', () => {
    const cases = parseReturns([
      HEADER,
      row('14.12.2026', 'Отказ', 'Y2876 COFFEE', 'замаленька'),
      row('13.12.2026', 'автоповернення', 'Y2876 COFFEE', 'не сподобалась', 'Оля'),
      row('12.12.2026', 'Обмен', 'M1309 D.GRAY', 'обмін на іншу модель'),
      row('05.12.2026', 'Отказ', 'M1309 D.GRAY', 'мала'),
      row('', 'Отказ', 'X', 'y'),
    ]);

    expect(cases).toHaveLength(4);
    expect(JSON.stringify(cases)).not.toContain('Клієнт');
    const result = summarizeReturns({ cases, now: new Date('2026-12-15T10:00:00Z'), orders: { current: 200, previous: 100 } }) as {
      this_week: { refusals: number; returns: number; exchanges: number; lost_sum: number; lost_rate: number };
      last_week: { refusals: number; lost_rate: number };
      models: Array<{ model: string; lost: number; exchanges: number }>;
      reasons: Array<{ group: string; count: number }>;
    };

    expect(result.this_week).toMatchObject({ refusals: 1, returns: 1, exchanges: 1, lost_sum: 5900, lost_rate: 1 });
    expect(result.last_week).toMatchObject({ refusals: 1, lost_rate: 1 });
    expect(result.models).toEqual([{ model: 'Y2876', lost: 2, exchanges: 0, reason: 'Размер (мала, велика)' }, { model: 'M1309', lost: 1, exchanges: 1, reason: 'Обмен на другую модель' }]);
    expect(result.reasons[0]).toEqual({ group: 'Размер (мала, велика)', count: 2 });
  });
});
