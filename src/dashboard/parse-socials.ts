/** One row of «Соцсети MagicBag» → «Соцсети» (the Meta agent, since 2026-12-16): one account, one Meta day. Empty = Meta does not give it. */
export type SocialDay = {
  date: string;
  account: string;
  followers: number | null;
  followerGain: number | null;
  newFollows: number | null;
  reach: number | null;
  views: number | null;
  interactions: number | null;
  comments: number | null;
  profileVisits: number | null;
  posts: number | null;
  reels: number | null;
};

const DATE = /^(\d{2})\.(\d{2})\.(\d{4})$/;
const NEW_FOLLOWS = /новых подписок:\s*(\d+)/i;

const numberOrNull = (cell: string | undefined): number | null => {
  const text = (cell ?? '').replace(/\s/g, '').replace(',', '.');
  if (text === '') return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
};

/**
 * Columns are found by their header names (the owner's brief: Дата | Аккаунт | Площадка | Подписчики | … | Примечание).
 * Instagram has no follower count for past days; its new follows are only written in the note («новых подписок: 117»).
 */
export function parseSocials(rows: string[][]): SocialDay[] {
  const header = (rows[0] ?? []).map((cell) => cell.trim());
  const at = (name: string): number => header.indexOf(name);
  const columns = { date: at('Дата'), account: at('Аккаунт'), followers: at('Подписчики'), gain: at('Прирост подписчиков'), reach: at('Охват'), views: at('Просмотры'), interactions: at('Взаимодействия'), comments: at('Комментарии'), visits: at('Визиты профиля'), posts: at('Публикаций'), reels: at('Reels'), note: at('Примечание') };
  if (columns.date < 0 || columns.account < 0) return [];
  return rows.slice(1).flatMap((row): SocialDay[] => {
    const match = DATE.exec((row[columns.date] ?? '').trim());
    const account = (row[columns.account] ?? '').trim();
    if (!match || !account) return [];
    const cell = (index: number): number | null => (index >= 0 ? numberOrNull(row[index]) : null);
    const follows = NEW_FOLLOWS.exec(columns.note >= 0 ? row[columns.note] ?? '' : '');
    return [{
      date: `${match[3]}-${match[2]}-${match[1]}`,
      account,
      followers: cell(columns.followers),
      followerGain: cell(columns.gain),
      newFollows: follows ? Number(follows[1]) : null,
      reach: cell(columns.reach),
      views: cell(columns.views),
      interactions: cell(columns.interactions),
      comments: cell(columns.comments),
      profileVisits: cell(columns.visits),
      posts: cell(columns.posts),
      reels: cell(columns.reels),
    }];
  });
}
