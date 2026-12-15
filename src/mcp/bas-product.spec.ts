import { toBasProduct } from './bas-product';

describe('toBasProduct', () => {
  it('keeps only the known fields and counts the four sale warehouses', () => {
    const product = toBasProduct({
      article: 'M1 BLACK', model: 'M1', name: 'сумка', color: 'BLACK', barcodes: ['2000000000001', 5], price: 3800, promo_price: null, stock_free: 7,
      stock_by_warehouse: [{ warehouse: 'Склад Раса', qty: 2 }, { warehouse: 'Сайт', qty: 5 }, { warehouse: 'bad' }], updated_at: '2026-12-15T10:00:00+02:00', purchase_price: 1200, supplier: 'secret',
    });

    expect(product).toEqual({
      article: 'M1 BLACK', model: 'M1', name: 'сумка', color: 'BLACK', barcodes: ['2000000000001'], price: 3800, promo_price: null, stock_free: 7,
      stock_by_warehouse: [{ warehouse: 'Склад Раса', qty: 2 }, { warehouse: 'Сайт', qty: 5 }], stock_sale_warehouses: 2, updated_at: '2026-12-15T10:00:00+02:00',
    });
    expect(product).not.toHaveProperty('purchase_price');
  });

  it('drops a row without an article', () => {
    expect(toBasProduct({ model: 'X' })).toBeNull();
    expect(toBasProduct('text')).toBeNull();
  });
});
