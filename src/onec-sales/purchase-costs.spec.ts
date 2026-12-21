import { parseOneCDocuments, parseReceiptLines } from './parse-onec-documents';
import { buildPurchaseCosts, findPurchaseCost } from './purchase-costs';

const receipts = parseReceiptLines([
  { doc_date: '2026-11-01T10:00:00', lines: [{ article: 'CD8425 BLACK', barcode: '111', purchase_price: 600 }, { article: 'M1126BL COFFEE', barcode: '222', purchase_price: 0 }] },
  { doc_date: '2026-12-10T10:00:00', lines: [{ article: 'CD8425 BLACK', barcode: '111', purchase_price: 667 }] },
  { doc_date: '2026-12-01T10:00:00', lines: [{ article: 'E560-4/BROWN', barcode: null, purchase_price: 874 }] },
  'junk',
]);
const costs = buildPurchaseCosts(receipts);

describe('purchase costs', () => {
  it('drops lines without a purchase price', () => {
    expect(receipts.map((line) => line.article)).toEqual(['CD8425 BLACK', 'CD8425 BLACK', 'E560-4/BROWN']);
  });

  it('takes the price of the last invoice on or before the sale day', () => {
    expect(findPurchaseCost({ costs, article: 'CD8425 BLACK', barcode: '111', date: '2026-12-09' })).toBe(600);
    expect(findPurchaseCost({ costs, article: 'CD8425 BLACK', barcode: '111', date: '2026-12-10' })).toBe(667);
  });

  it('finds a return by article (no barcode) and a markdown by its original article', () => {
    expect(findPurchaseCost({ costs, article: 'cd8425  black', barcode: null, date: '2026-12-15' })).toBe(667);
    expect(findPurchaseCost({ costs, article: 'E560-4/BROWN_УЦІНКА 30%', barcode: '999', date: '2026-12-15' })).toBe(874);
  });

  it('knows nothing before the first invoice or of an unknown model', () => {
    expect(findPurchaseCost({ costs, article: 'CD8425 BLACK', barcode: '111', date: '2026-10-01' })).toBeNull();
    expect(findPurchaseCost({ costs, article: 'G901 RED', barcode: '333', date: '2026-12-15' })).toBeNull();
  });

  it('reads 1С documents by their day and drops those without a date', () => {
    const docs = parseOneCDocuments([{ doc_date: '2026-12-15T10:48:01', warehouse: 'Сайт', lines: [{ article: 'A', barcode: '1', qty: 2, sum: 100 }] }, { warehouse: 'Сайт', lines: [] }]);
    expect(docs).toEqual([{ date: '2026-12-15', warehouse: 'Сайт', lines: [{ article: 'A', barcode: '1', qty: 2, sum: 100 }] }]);
  });
});
