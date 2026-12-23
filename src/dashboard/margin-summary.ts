import type { OneCDocument, OneCSaleLine } from '../onec-sales/onec-sales.types';
import { NOT_GOODS_BARCODES } from '../onec-sales/onec-sales.constants';
import { findPurchaseCost, type PurchaseCosts } from '../onec-sales/purchase-costs';
import { pacePoints, paceOf, rateOf } from './month-pace';
import { byPeriod, chartWindow, datesOf, isInside, monthWindows, shiftDate, yesterdayOf, type MonthWindows, type Window } from './periods';

/** Money of a group of documents. margin and margin_pct count only lines whose purchase price is known. */
type MarginTotals = { revenue: number; returns: number; net: number; cost: number; margin: number; margin_pct: number | null; units: number; no_cost_sum: number };

type WarehouseTotals = { warehouse: string; net: number };

type Costed = { date: string; warehouse: string; sign: 1 | -1; qty: number; sum: number; cost: number | null };

/** The warehouse the Instagram managers sell from, as 1С names it. */
const INSTAGRAM = 'INSTAGRAM';

// Returns come without a barcode, but the barcode is part of this item's article.
const isGoods = (line: OneCSaleLine): boolean => !NOT_GOODS_BARCODES.some((barcode) => line.barcode === barcode || line.article.includes(barcode));

function costLines(params: { docs: OneCDocument[]; sign: 1 | -1; costs: PurchaseCosts }): Costed[] {
  return params.docs.flatMap((doc) =>
    doc.lines.filter(isGoods).map((line) => {
      const unit = findPurchaseCost({ costs: params.costs, article: line.article, barcode: line.barcode, date: doc.date });
      return { date: doc.date, warehouse: doc.warehouse, sign: params.sign, qty: line.qty, sum: line.sum, cost: unit === null ? null : unit * line.qty };
    }),
  );
}

function totals(lines: Costed[]): MarginTotals {
  const add = (pick: (line: Costed) => number): number => Math.round(lines.reduce((total, line) => total + pick(line), 0));
  const known = lines.filter((line) => line.cost !== null);
  const knownNet = Math.round(known.reduce((total, line) => total + line.sign * line.sum, 0));
  const cost = Math.round(known.reduce((total, line) => total + line.sign * (line.cost ?? 0), 0));
  const revenue = add((line) => (line.sign === 1 ? line.sum : 0));
  const returns = add((line) => (line.sign === -1 ? line.sum : 0));
  return {
    revenue,
    returns,
    net: revenue - returns,
    cost,
    margin: knownNet - cost,
    margin_pct: knownNet > 0 ? Math.round(((knownNet - cost) / knownNet) * 1000) / 10 : null,
    units: add((line) => line.sign * line.qty),
    no_cost_sum: add((line) => (line.cost === null ? line.sum : 0)),
  };
}

/**
 * Sales, returns, purchase cost and margin from 1С for the director's page (owner, 2026-12-17; rules from the merchandiser,
 * 2026-12-21; by month since 2026-12-22): the month against the same days of the month before, yesterday against the day
 * before, each day, and every warehouse for the month and for yesterday. A returned item takes its revenue and its cost back
 * on the day of the return. Lines with no receipt invoice count in the revenue but not in the margin, their sum is shown apart.
 */
export function summarizeMargin(params: { sales: OneCDocument[]; returns: OneCDocument[]; costs: PurchaseCosts; now: Date }): object {
  const windows = monthWindows(yesterdayOf(params.now));
  const lines = [...costLines({ docs: params.sales, sign: 1, costs: params.costs }), ...costLines({ docs: params.returns, sign: -1, costs: params.costs })];
  const within = (window: Window): Costed[] => lines.filter((line) => isInside(line.date, window));
  const byDay = (picked: Costed[]): object[] => datesOf(chartWindow(windows.day[1])).map((date) => ({ date, ...totals(picked.filter((line) => line.date === date)) }));
  const instagram = lines.filter((line) => line.warehouse === INSTAGRAM);
  return {
    windows,
    ...byPeriod(windows, (window) => totals(within(window))),
    days: byDay(lines),
    // The page's two daily charts show Instagram alone (owner, 2026-12-23).
    instagram_days: byDay(instagram),
    instagram_pace: instagramPace({ lines: instagram, windows }),
    warehouses: { month: byWarehouse(within(windows.month)), day: byWarehouse(within(windows.day)) },
  };
}

/** Instagram money of the month, carried on to its last day at the same pace (owner, 2026-12-23). */
function instagramPace(params: { lines: Costed[]; windows: MonthWindows }): object {
  const { lines, windows } = params;
  const totalsIn = (window: Window): MarginTotals => totals(lines.filter((line) => isInside(line.date, window)));
  const netIn = (window: Window): number => totalsIn(window).net;
  return {
    net: paceOf({ windows, sumIn: netIn }),
    margin: paceOf({ windows, sumIn: (window) => totalsIn(window).margin }),
    margin_pct: rateOf({ windows, rateIn: (window) => totalsIn(window).margin_pct }),
    points: pacePoints({ windows, sumIn: netIn }),
  };
}

function byWarehouse(lines: Costed[]): WarehouseTotals[] {
  const names = [...new Set(lines.map((line) => line.warehouse))];
  return names.map((warehouse) => ({ warehouse, ...totals(lines.filter((line) => line.warehouse === warehouse)) })).sort((a, b) => b.net - a.net);
}

/** The two calendar months the summary needs, each as one 1С period (1С refuses more than 31 days per request). */
export function marginPeriods(now: Date): Array<{ from: string; to: string }> {
  const { month, previous_month } = monthWindows(yesterdayOf(now));
  return [{ from: previous_month[0], to: shiftDate(month[0], -1) }, { from: month[0], to: month[1] }];
}
