import type { Product } from './shop-data.types';

/** Where each brand is made, as the owner told it (2026-12-28); a brand that is not here is left to a manager. */
const COUNTRY_BY_BRAND = new Map<string, string>([
  ['BALINA', 'Китай'],
  ['TONY BELLUCCI', 'Туреччина'],
]);

/** The card line about the production country; empty when the owner has not named one for the brand. */
export function describeProductionCountry(product: Product): string {
  const names = [product.title, ...product.names].map((name) => name.trim().toUpperCase());
  const brand = [...COUNTRY_BY_BRAND.keys()].find((known) => names.some((name) => name.startsWith(known)));
  return brand ? `Виробництво: фабричне, ${COUNTRY_BY_BRAND.get(brand)}` : '';
}
