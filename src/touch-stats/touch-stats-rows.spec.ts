import { buildTouchStatsRows, buildWeeklyStatsRows, type StatsTouch } from './touch-stats-rows';

const NOW = new Date('2026-12-02T08:00:00Z');

function touch(params: { at: string; status?: string; repliedAt?: string; orderedAt?: string }): StatsTouch {
  return {
    touchedAt: new Date(params.at),
    sourceStatus: params.status ?? 'Вибір товару',
    repliedAt: params.repliedAt ? new Date(params.repliedAt) : null,
    orderedAt: params.orderedAt ? new Date(params.orderedAt) : null,
  };
}

describe('buildTouchStatsRows', () => {
  const touches = [
    // 27.11 in Kyiv (UTC+2): 11:00 is the first shift, 18:30 the second.
    touch({ at: '2026-11-27T09:00:00Z', repliedAt: '2026-11-27T09:05:00Z', orderedAt: '2026-11-27T15:00:00Z' }),
    touch({ at: '2026-11-27T16:30:00Z', status: 'Новий БОТ', repliedAt: '2026-11-29T07:00:00Z', orderedAt: '2026-11-29T13:00:00Z' }),
    touch({ at: '2026-11-27T10:00:00Z' }),
    touch({ at: '2026-12-01T10:00:00Z', repliedAt: '2026-12-01T12:00:00Z' }),
  ];
  const [header, total, newest, oldest] = buildTouchStatsRows({ touches, now: NOW });

  it('puts the header, the total and then the days, newest first', () => {
    expect(header[0]).toBe('Дата касания');
    expect(total.slice(0, 8)).toEqual(['Всего', 4, 3, 1, 3, 2, '75%', '50%']);
    expect(newest[0]).toBe('01.12.2026');
    expect(oldest[0]).toBe('27.11.2026');
  });

  it('splits a day by shift, by status and by same-day or later order', () => {
    expect(oldest.slice(1, 21)).toEqual([3, 2, 1, 2, 2, '67%', '67%', 1, 1, 2, 1, 1, '50%', '50%', 1, 1, 1, '100%', '100%', 'считается до 04.12']);
  });

  it('groups weeks from Tuesday to Monday', () => {
    // 2026-12-01 is a Tuesday: 27.11 (Friday) belongs to the week of 24.11, 01.12 opens the next one.
    const [weekHeader, , thisWeek, lastWeek] = buildWeeklyStatsRows({ touches, now: NOW });
    expect(weekHeader[0]).toBe('Неделя (вт–пн)');
    expect(thisWeek.slice(0, 2)).toEqual(['01.12–07.12.2026', 1]);
    expect(lastWeek.slice(0, 2)).toEqual(['24.11–30.11.2026', 3]);
  });

  it('marks a day final once a week has passed since its last touch', () => {
    const [, , day] = buildTouchStatsRows({ touches: [touch({ at: '2026-11-20T10:00:00Z' })], now: NOW });
    expect(day[20]).toBe('итог');
  });
});
