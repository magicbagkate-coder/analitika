import { parseSocials } from './parse-socials';
import { summarizeSocials } from './socials-summary';

const HEADER = ['Дата', 'Аккаунт', 'Площадка', 'Подписчики', 'Прирост подписчиков', 'Охват', 'Просмотры', 'Взаимодействия', 'Лайки', 'Комментарии', 'Сохранения', 'Репосты', 'Ответы на сторис', 'Визиты профиля', 'Клики по ссылке', 'Публикаций', 'Reels', 'Сторис', 'Примечание'];
const row = (date: string, account: string, cells: { followers?: string; gain?: string; reach: string; comments?: string; note?: string }): string[] =>
  [date, account, account.startsWith('Instagram') ? 'Instagram' : 'Facebook', cells.followers ?? '', cells.gain ?? '', cells.reach, '10', '5', '', cells.comments ?? '', '', '', '', '3', '', '1', '1', '', cells.note ?? ''];

describe('parseSocials', () => {
  it('keeps empty cells as null and reads Instagram new follows from the note', () => {
    const [day] = parseSocials([HEADER, row('13.12.2026', 'Instagram 1', { reach: '106875', comments: '905', note: 'сутки Meta; новых подписок: 117; отписки Meta не отдаёт' })]);

    expect(day).toMatchObject({ date: '2026-12-13', account: 'Instagram 1', reach: 106875, comments: 905, followers: null, followerGain: null, newFollows: 117 });
  });

  it('skips rows without a proper date', () => {
    expect(parseSocials([HEADER, row('', 'Instagram 1', { reach: '1' }), row('итого', 'Facebook 1', { reach: '1' })])).toEqual([]);
  });
});

describe('summarizeSocials', () => {
  it('compares the last 7 days in the sheet with the 7 before, per account in a fixed order', () => {
    const rows = [HEADER];
    for (let d = 1; d <= 14; d += 1) {
      const date = `${String(d).padStart(2, '0')}.12.2026`;
      rows.push(row(date, 'Facebook 1', { followers: String(6000 + d), gain: '2', reach: d > 7 ? '20' : '10' }));
      rows.push(row(date, 'Instagram 1', { reach: '100', comments: '4', note: 'новых подписок: 3' }));
    }
    const result = summarizeSocials(parseSocials(rows)) as { window: string[]; accounts: Array<{ account: string; followers: number | null; this_week: { reach: number; comments: number | null; new_followers: number }; last_week: { reach: number } }> };

    expect(result.window).toEqual(['2026-12-08', '2026-12-14']);
    expect(result.accounts.map((a) => a.account)).toEqual(['Instagram 1', 'Facebook 1']);
    expect(result.accounts[1]).toMatchObject({ followers: 6014, this_week: { reach: 140, comments: null, new_followers: 14 }, last_week: { reach: 70 } });
    expect(result.accounts[0].this_week).toMatchObject({ reach: 700, comments: 28, new_followers: 21 });
  });

  it('ends the 7 days at the last day with reach: a day written with followers only does not count yet', () => {
    const rows = [HEADER];
    for (let d = 1; d <= 14; d += 1) rows.push(row(`${String(d).padStart(2, '0')}.12.2026`, 'Instagram 1', { reach: '100' }));
    rows.push(row('15.12.2026', 'Instagram 1', { followers: '270000', reach: '' }));
    const result = summarizeSocials(parseSocials(rows)) as { window: string[]; last_date: string; accounts: Array<{ followers: number | null; this_week: { reach: number } }> };

    expect(result.window).toEqual(['2026-12-08', '2026-12-14']);
    expect(result.last_date).toBe('2026-12-15');
    expect(result.accounts[0]).toMatchObject({ followers: 270000, this_week: { reach: 700 } });
  });

  it('says there is nothing yet for an empty sheet', () => {
    expect(summarizeSocials([])).toEqual({ accounts: [], days: [], window: null, last_date: null, month: null });
  });
});

describe('Reels and posts of the month', () => {
  it('counts Reels and the posts that are not Reels, per account and day, from the 1st of the month', () => {
    const rows = [HEADER, row('30.11.2026', 'Instagram 1', { reach: '1' }), row('01.12.2026', 'Instagram 1', { reach: '1' }), row('02.12.2026', 'Instagram 1', { reach: '1' })];
    rows[2][15] = '20'; rows[2][16] = '18'; rows[3][15] = '5'; rows[3][16] = '7';
    const result = summarizeSocials(parseSocials(rows)) as { month: { from: string; totals: Array<{ reels: number; posts: number }>; days: Array<{ date: string; accounts: Array<{ reels: number; posts: number }> }> } };

    expect(result.month.from).toBe('2026-12-01');
    expect(result.month.days.map((d) => d.accounts[0])).toEqual([{ account: 'Instagram 1', reels: 18, posts: 2 }, { account: 'Instagram 1', reels: 7, posts: 0 }]);
    expect(result.month.totals[0]).toMatchObject({ reels: 25, posts: 2 });
  });
});
