/** One row of the 1С /stock/all answer (only the fields the agent uses). */
export type OneCRow = {
  article: string;
  model: string;
  name: string;
  price: number | null;
  /** The Instagram price: models the owner puts on promotion sell at it (confirmed 2026-12-11 against her «продажи по скидкам» sheet). */
  promo_price: number | null;
  stock_by_warehouse: { warehouse: string; qty: number }[];
};

/** The 1С rows reduced to what the shop sells: stock in the sale warehouses and the 1С price of each variant. */
export type OneCSnapshot = {
  /** Variants in the sale warehouses with their pieces. */
  items: { name: string; variant: string; model: string; available: number }[];
  prices: { [variant: string]: number };
  /** The full 1С price of each variant, before any promo: a sheet row "-1000 грн" is worked out from it. */
  regularPrices: { [variant: string]: number };
  fetchedAt: number;
};
