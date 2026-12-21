import type { OneCDocument, OneCSaleLine } from '../onec-sales/onec-sales.types';
import { NOT_GOODS_BARCODES } from '../onec-sales/onec-sales.constants';
import { findPurchaseCost, type PurchaseCosts } from '../onec-sales/purchase-costs';
import { weekWindows } from './marketing-summary';

type Window = [string, string];

/** Money of a group of documents. margin and margin_pct count only lines whose purchase price is known. */
type MarginTotals = { revenue: number; returns: number; net: number; cost: number; margin: number; margin_pct: number | null; units: number; no_cost_sum: number };

type Costed = { date: string; warehouse: string; sign: 1 | -1; qty: number; sum: number; cost: number | null };

const DAY_MS = 86_400_000;
const shift = (date: string, days: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const inside = (line: Costed, window: Window): boolean => line.date >= window[0] && line.date <= window[1];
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
 * 2026-12-21): the last 7 finished days against the 7 before, each of the 14 days, and every warehouse over the last 7 days.
 * A returned item takes its revenue and its cost back on the day of the return. Lines with no receipt invoice count in the
 * revenue but not in the margin, and their sum is shown apart.
 */
export function summarizeMargin(params: { sales: OneCDocument[]; returns: OneCDocument[]; costs: PurchaseCosts; now: Date }): object {
  const { current, previous } = weekWindows(params.now);
  const lines = [...costLines({ docs: params.sales, sign: 1, costs: params.costs }), ...costLines({ docs: params.returns, sign: -1, costs: params.costs })];
  const week = lines.filter((line) => inside(line, current));
  const warehouses = [...new Set(week.map((line) => line.warehouse))];
  return {
    window: current,
    previous_window: previous,
    this_week: totals(week),
    last_week: totals(lines.filter((line) => inside(line, previous))),
    days: Array.from({ length: 14 }, (_, index) => shift(previous[0], index)).map((date) => ({ date, ...totals(lines.filter((line) => line.date === date)) })),
    warehouses: warehouses.map((warehouse) => ({ warehouse, ...totals(week.filter((line) => line.warehouse === warehouse)) })).sort((a, b) => b.net - a.net),
  };
}

/** The 14 finished days the summary needs, as one 1С period. */
export function marginPeriod(now: Date): { from: string; to: string } {
  const { current, previous } = weekWindows(now);
  return { from: previous[0], to: current[1] };
}
