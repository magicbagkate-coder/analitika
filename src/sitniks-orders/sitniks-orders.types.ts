/** One line of an order. `title` ends with the 1С variant: "BALINA … - 0C-00039537 - M1316 COFFEE (sku-…)" (checked live 2026-12-10). */
export type OrderProduct = { title: string; quantity: number };

export type Order = { id: number; products: OrderProduct[] };

export type ListOrdersResponse = { data: Order[]; count: number };
