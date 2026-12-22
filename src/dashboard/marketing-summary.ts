import type { AdDay } from './parse-marketing';

import { byPeriod, chartWindow, isInside, kyivDate, monthWindows, type Window } from './periods';

const round = (value: number): number => Math.round(value * 100) / 100;

function adTotals(days: AdDay[]): object {
  const sum = (pick: (day: AdDay) => number): number => round(days.reduce((total, day) => total + pick(day), 0));
  const spend = sum((day) => day.adSpend + day.otherSpend);
  const sales = sum((day) => day.sales);
  return { spend, ad_spend: sum((day) => day.adSpend), sales, buyer_cost: sales > 0 ? round(spend / sales) : null, leads: sum((day) => day.leads), target: sum((day) => day.target), himawari: { spend: sum((day) => day.himawariSpend), sales: sum((day) => day.himawariSales) }, bags: { spend: sum((day) => day.bagsSpend), sales: sum((day) => day.bagsSales) }, poland: { spend: sum((day) => day.polandSpend), sales: sum((day) => day.polandSales) } };
}

/**
 * Ad spend in $ (ads + other costs, Poland apart as Валя keeps it), sales and cost per buyer: for the month and for the last
 * reported day, per account, by day. The periods end at the last day Валя has written, so a late report is not a fall.
 */
export function summarizeAds(params: { days: AdDay[]; now: Date }): object {
  const days = params.days.filter((day) => day.date < kyivDate(params.now));
  const end = days.map((day) => day.date).sort().pop();
  if (!end) return { error: 'нет отчётов по рекламе' };
  const windows = monthWindows(end);
  const accounts = [...new Set(days.map((day) => day.account))].sort();
  const dates = [...new Set(days.map((day) => day.date))].filter((date) => isInside(date, chartWindow(end))).sort();
  const within = (window: Window, account?: string): AdDay[] => days.filter((day) => isInside(day.date, window) && (account === undefined || day.account === account));
  return {
    windows,
    ...byPeriod(windows, (window) => adTotals(within(window))),
    accounts: accounts.map((account) => ({ account, ...byPeriod(windows, (window) => adTotals(within(window, account))) })),
    days: dates.map((date) => ({ date, accounts: accounts.map((account) => ({ account, ...adTotals(within([date, date], account)) })) })),
    last_date: end,
  };
}
