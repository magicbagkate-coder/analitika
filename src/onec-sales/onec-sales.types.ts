/** One line of a 1С sale or return: barcode is null on returns (1С does not send it there). */
export type OneCSaleLine = { article: string; barcode: string | null; qty: number; sum: number };

/** A 1С sale or return document; date is the Kyiv calendar day (YYYY-MM-DD). */
export type OneCDocument = { date: string; warehouse: string; lines: OneCSaleLine[] };

/** One line of a receipt invoice: price is the purchase price per unit in UAH (1С converts at a rate that includes delivery). */
export type ReceiptLine = { date: string; article: string; barcode: string | null; price: number };

export type OneCDocumentKind = 'sales' | 'returns';
