/** One 1С product row as the MCP tools hand it out: a whitelist, so a field added to 1С later never leaks by accident. */
export type BasProduct = {
  article: string;
  model: string;
  name: string;
  color: string;
  barcodes: string[];
  price: number | null;
  /** The «Instagram» price of promoted and marked-down items. */
  promo_price: number | null;
  /** Pieces over ALL 1С warehouses; whether 1С subtracts reserved orders is not confirmed yet. */
  stock_free: number;
  stock_by_warehouse: { warehouse: string; qty: number }[];
  /** Pieces in the four warehouses the shop sells from. */
  stock_sale_warehouses: number;
  /** The moment 1С answered (its data are live), not the time this item last changed. */
  updated_at: string | null;
};

export type BasPing = { available: boolean; status: number | null; latency_ms: number; bas_updated_at: string | null };

export type FullList = { rows: BasProduct[]; loadedAt: number };

/** A JSON-RPC 2.0 request or notification (a notification has no id). */
export type RpcRequest = { jsonrpc: '2.0'; id?: string | number | null; method: string; params?: unknown };

export type RpcResponse = { jsonrpc: '2.0'; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

export type ToolDefinition = { name: string; description: string; inputSchema: unknown; annotations?: unknown; _meta?: unknown };

/** structuredContent: the same data as an object, which a ChatGPT widget reads as window.openai.toolOutput. */
export type ToolResult = { content: Array<{ type: 'text'; text: string }>; isError: boolean; structuredContent?: unknown };
