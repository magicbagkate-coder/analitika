import { splitManagerScreens } from './manager-screens';

const TODAY = new Date('2026-12-15T10:00:00Z');
const row = (image: string, period: string, who: string, metric: string, value: string, number: string): string[] => ['15.12.2026', period, '', who, metric, value, number, image];

describe('splitManagerScreens', () => {
  const rows = [
    row('money', '14.12', 'Наталья', 'Выручка ФАКТ на день отчёта (грн)', '605 587,00', '605587'),
    row('money', '14.12', 'Алина', 'Выручка ФАКТ на день отчёта (грн)', '585 348,00', '585348'),
    row('shift14', '14.12', 'Смена 1 (Оля)', 'Конверсия ПЛАН (Факт)', '17,8%', '17.8'),
    row('shift14', '14.12', 'Смена 1 (Оля)', 'Выручка План (План)', '80 794', '80794'),
    row('shift14', '14.12', 'Смена 1 (Оля)', 'Выручка План (Факт)', '72 450', '72450'),
    row('shift14', '14.12', 'Смена 1 (Оля)', 'Закаы План (Факт)', '26', '26'),
    row('shift14', '14.12', 'Смена 1 (Оля)', 'Средний чек', '2 786', '2786'),
    row('shift14', '14.12', 'Смена 1 (Оля)', 'Лиды целевые ПЛАН', '146', '146'),
    row('shift14', '14.12', 'Смена 2 (Алина)', 'Выручка План (Факт)', '76 617', '76617'),
    row('shift13old', '13.12', 'Смена 1 (Оля)', 'Выручка План (Факт)', '1', '1'),
    row('shift13', '13.12', 'Смена 1 (Оля)', 'Выручка План (Факт)', '86 110', '86110'),
  ];

  it('keeps the money table even when shift reports came after it', () => {
    const { money } = splitManagerScreens({ rows, today: TODAY }) as { money: { rows: Array<{ manager: string }> } };
    expect(money.rows.map((item) => item.manager)).toEqual(['Наталья', 'Алина']);
  });

  it('reads the facts of every shift, the latest screenshot of a day winning, oldest day first', () => {
    const { shifts } = splitManagerScreens({ rows, today: TODAY });
    expect(shifts).toEqual([
      { date: '2026-12-13', shift: '1', manager: 'Оля', revenue: 86110, orders: null, avgCheck: null, conversion: null, leads: null, upsells: null },
      { date: '2026-12-14', shift: '1', manager: 'Оля', revenue: 72450, orders: 26, avgCheck: 2786, conversion: 17.8, leads: 146, upsells: null },
      { date: '2026-12-14', shift: '2', manager: 'Алина', revenue: 76617, orders: null, avgCheck: null, conversion: null, leads: null, upsells: null },
    ]);
  });
});
