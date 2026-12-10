import { extractOrderVariant } from './order-variant';

describe('extractOrderVariant', () => {
  it('takes the 1С variant from the end of an order line title', () => {
    const title = 'BALINA  клатч довгий з клапан шоколад ламана шкіра M1316 COFFEE - 0C-00039537 - M1316 COFFEE (sku-BALINA  клатч … - 0C-00039537 - M1316 COFFEE)';
    expect(extractOrderVariant(title)).toBe('M1316 COFFEE');
  });

  it('cuts a 1С code glued to the variant', () => {
    expect(extractOrderVariant('BALINA сумка - 0C-00036337 M1044 COFFEE')).toBe('M1044 COFFEE');
  });
});
