/** One line of available_<date>.json: 1С stock minus the open orders (built from the owner's stock files). */
export type StockItem = { name: string; variant: string; model: string; available: number };

/** One colour of a product that can be sold now. */
export type ProductColour = { variant: string; available: number; salePrice?: number; price?: number };

/** A model as the agent sees it: the photo-base key, its price, sizes and the colours in stock. */
export type Product = {
  key: string;
  title: string;
  /** Names from the stock file: brand, kind of bag, colour and material in Ukrainian. */
  names: string[];
  price: number | null;
  size: string | null;
  colours: ProductColour[];
  photoIds: string[];
};

/** One situation of the dialog library (library/<situation>.json on the server). */
export type Playbook = {
  situation: string;
  summary: string;
  rules: string[];
  examples: { client: string; manager: string }[];
  avoid: string[];
};

/** One real exchange from the 2000-dialog library: what a client wrote and what our manager answered. */
export type RealExchange = { situation: string; client: string; manager: string; fromOrder: boolean };

export type ShopData = { products: Product[]; playbooks: Playbook[]; exchanges: RealExchange[]; loadedAt: number; stockFile: string };
