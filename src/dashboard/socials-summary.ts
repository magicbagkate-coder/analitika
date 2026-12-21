import type { SocialDay } from './parse-socials';

const DAY_MS = 86_400_000;
const CHART_DAYS = 30;
const ACCOUNT_ORDER = ['Instagram 1', 'Instagram 2', 'Facebook 1', 'Facebook 2'];

type SocialTotals = { reach: number | null; views: number | null; interactions: number | null; comments: number | null; profile_visits: number | null; new_followers: number | null; posts: number | null; reels: number | null };

/** Posts other than Reels: Meta counts a Reel as a publication too (owner, 2026-12-16: «количество рилсов … и количество постов»). */
const postsOnly = (day: SocialDay | undefined): number | null => (day?.posts === null || day?.posts === undefined ? null : Math.max(0, day.posts - (day.reels ?? 0)));

const shift = (date: string, days: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** A sum that stays null when Meta gave none of the days, so «no data» never shows as 0. */
function sumOf(days: SocialDay[], pick: (day: SocialDay) => number | null): number | null {
  const known = days.map(pick).filter((value): value is number => value !== null);
  return known.length ? known.reduce((total, value) => total + value, 0) : null;
}

function socialTotals(days: SocialDay[]): SocialTotals {
  return {
    reach: sumOf(days, (day) => day.reach),
    views: sumOf(days, (day) => day.views),
    interactions: sumOf(days, (day) => day.interactions),
    comments: sumOf(days, (day) => day.comments),
    profile_visits: sumOf(days, (day) => day.profileVisits),
    // Facebook gives the net gain; Instagram only the new follows, from the note.
    new_followers: sumOf(days, (day) => day.followerGain ?? day.newFollows),
    posts: sumOf(days, (day) => day.posts),
    reels: sumOf(days, (day) => day.reels),
  };
}

/**
 * Instagram 1/2 and Facebook 1/2: the last 7 Meta days in the sheet against the 7 before (the agent fills a day only
 * after Meta closes it, so the window ends at the sheet's last date, not yesterday), and the last 30 days per account.
 */
export function summarizeSocials(days: SocialDay[]): object {
  const lastDate = days.map((day) => day.date).sort().pop();
  if (!lastDate) return { accounts: [], days: [], window: null, last_date: null, month: null };
  // The agent writes a closed day first with followers and posts only, reach and the rest the next morning (2026-12-21):
  // the 7-day comparison ends at the last day with reach, so a half-written day does not show as a fall.
  const measured = days.filter((day) => day.reach !== null).map((day) => day.date).sort().pop() ?? lastDate;
  const current: [string, string] = [shift(measured, -6), measured];
  const previous: [string, string] = [shift(measured, -13), shift(measured, -7)];
  const inside = (day: SocialDay, window: [string, string]): boolean => day.date >= window[0] && day.date <= window[1];
  const known = [...new Set(days.map((day) => day.account))];
  const accounts = [...ACCOUNT_ORDER.filter((name) => known.includes(name)), ...known.filter((name) => !ACCOUNT_ORDER.includes(name)).sort()];
  const mine = (account: string): SocialDay[] => days.filter((day) => day.account === account);
  const dates = [...new Set(days.map((day) => day.date))].sort().slice(-CHART_DAYS);
  const monthDates = [...new Set(days.map((day) => day.date))].filter((date) => date.slice(0, 7) === lastDate.slice(0, 7)).sort();
  const inMonth = (account: string): SocialDay[] => mine(account).filter((day) => day.date.slice(0, 7) === lastDate.slice(0, 7));
  return {
    month: {
      from: monthDates[0],
      to: lastDate,
      totals: accounts.map((account) => ({ account, reels: sumOf(inMonth(account), (day) => day.reels), posts: sumOf(inMonth(account), postsOnly) })),
      days: monthDates.map((date) => ({ date, accounts: accounts.map((account) => { const hit = days.find((day) => day.date === date && day.account === account); return { account, reels: hit?.reels ?? null, posts: postsOnly(hit) }; }) })),
    },
    window: current,
    last_date: lastDate,
    accounts: accounts.map((account) => ({
      account,
      followers: mine(account).filter((day) => day.followers !== null).sort((a, b) => a.date.localeCompare(b.date)).pop()?.followers ?? null,
      this_week: socialTotals(mine(account).filter((day) => inside(day, current))),
      last_week: socialTotals(mine(account).filter((day) => inside(day, previous))),
    })),
    days: dates.map((date) => ({ date, accounts: accounts.map((account) => {
      const hit = days.find((day) => day.date === date && day.account === account);
      return { account, reach: hit?.reach ?? null, comments: hit?.comments ?? null, interactions: hit?.interactions ?? null };
    }) })),
  };
}
