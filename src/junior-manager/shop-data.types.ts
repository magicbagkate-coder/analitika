/** One line of available_<date>.json: 1С stock minus the open orders (built from the owner's stock files). */
export type StockItem = { name: string; variant: string; model: string; available: number };

/** One colour of a product that can be sold now. */
/** name: the 1С name of this colour variant; its Ukrainian colour word is what the client is told (D.APRICOT is «т.капучино» at BALINA, 2026-12-14). */
export type ProductColour = { variant: string; available: number; salePrice?: number; price?: number; name?: string; /** The full price of a marked-down («УЦІНКА») or discounted variant. */ fullPrice?: number };

/** What a catalogue photo shows: one of the model's 1С colours (OTHER = a colour not in stock, NONE = no bag) and the kind of shot (front, side, back, open, detail, on_model, other); sameModel is the strong model's verdict (yes | no | unsure) on an open-bag shot: an album once held another model's inside photo. */
/** office: a phone photo from the work group, not a photoshoot one. */
export type PhotoTag = { colour: string; view: string; sameModel?: string; office?: boolean; /** photo_straps.json: how surely the bag hangs on the shoulder in the photo, the higher the surer. */ strapScore?: number };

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
  /** Aligned with photoIds; null where the photo is not tagged yet. */
  photoTags?: (PhotoTag | null)[];
  /** Arrival-group photos of the model: used only to recognise it, never sent to a client. */
  recognitionFiles?: string[];
  /** The size as the staff wrote it, «16/9,5/23 см»: a reel shows the same numbers and the model is found by them. */
  sizeRecord?: string;
  /** How the model looks (silhouette, handles, texture, synonyms), made once from its photos: the 1С name often says nothing of it (a drawstring bag is «планшет»). */
  look?: string;
  /** What the model is for and what it has (a luggage-handle strap, a laptop pocket…), from the shop site (owner, 2026-12-16): «model_features.json». */
  features?: string;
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

/** An ideal answer to a real client message; facts about the bag are placeholders like [ціна] (owner, 2026-12-23). */
export type GoldenAnswer = { situation: string; client: string; answer: string; byOwner: boolean };

export type ShopData = { products: Product[]; playbooks: Playbook[]; exchanges: RealExchange[]; golden: RealExchange[]; loadedAt: number; stockFile: string };
