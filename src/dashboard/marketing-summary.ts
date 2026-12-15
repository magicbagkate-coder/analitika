import type { AdDay } from './parse-marketing';

const DAY_MS = 86_400_000;
const kyivDate = (date: Date): string => date.toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' });
const round = (value: number): number => Math.round(value * 100) / 100;

/** Two 7-day windows ending yesterday (Kyiv): the current one and the one before. */
export function weekWindows(now: Date): { current: [string, string]; previous: [string, string] } {
  const day = (back: number): string => kyivDate(new Date(now.getTime() - back * DAY_MS));
  return { current: [day(7), day(1)], previous: [day(14), day(8)] };
}

const inside = (date: string, window: [string, string]): boolean => date >= window[0] && date <= window[1];

function adTotals(days: AdDay[]): object {
  const sum = (pick: (day: AdDay) => number): number => round(days.reduce((total, day) => total + pick(day), 0));
  const spend = sum((day) => day.adSpend + day.otherSpend);
  const sales = sum((day) => day.sales);
  return { spend, ad_spend: sum((day) => day.adSpend), sales, buyer_cost: sales > 0 ? round(spend / sales) : null, leads: sum((day) => day.leads), target: sum((day) => day.target), himawari: { spend: sum((day) => day.himawariSpend), sales: sum((day) => day.himawariSales) }, bags: { spend: sum((day) => day.bagsSpend), sales: sum((day) => day.bagsSales) }, poland: { spend: sum((day) => day.polandSpend), sales: sum((day) => day.polandSales) } };
}

/** Ad spend in $ (ads + other costs, Poland apart as Валя keeps it), sales and cost per buyer: per window, per account, by day. */
export function summarizeAds(params: { days: AdDay[]; now: Date }): object {
  const { current, previous } = weekWindows(params.now);
  const accounts = [...new Set(params.days.map((day) => day.account))].sort();
  const dates = [...new Set(params.days.map((day) => day.date))].sort().slice(-14);
  const forAccount = (account: string, window: [string, string]): object => adTotals(params.days.filter((day) => day.account === account && inside(day.date, window)));
  return {
    window: current,
    this_week: adTotals(params.days.filter((day) => inside(day.date, current))),
    last_week: adTotals(params.days.filter((day) => inside(day.date, previous))),
    accounts: accounts.map((account) => ({ account, this_week: forAccount(account, current), last_week: forAccount(account, previous) })),
    days: dates.map((date) => ({ date, accounts: accounts.map((account) => ({ account, ...adTotals(params.days.filter((day) => day.date === date && day.account === account)) })) })),
    last_date: dates[dates.length - 1] ?? null,
  };
}

