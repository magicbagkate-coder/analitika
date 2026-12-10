import type { Product } from './shop-data.types';

/** One product as the agent reads it in a search result: only facts from the stock, price and size files. */
export function formatProductCard(product: Product): string {
  const colours = product.colours.length === 0
    ? 'немає в наявності'
    : product.colours.map((colour) => `${colour.variant} (${colour.available} шт)${colour.salePrice ? ` — акція -50% на останню одиницю: ${colour.salePrice} грн` : ''}`).join('; ');
  return [
    `Ключ моделі: ${product.key}`,
    product.title ? `Назва: ${product.title}` : '',
    product.names.length > 0 ? `З 1С: ${product.names.slice(0, 3).join(' | ')}` : '',
    `Ціна: ${product.price === null ? 'з 1С ще немає — називай лише ціну, яку магазин уже написав у цій переписці саме про цю модель; інакше не називай, "уточню" і handoff=manager' : `${product.price} грн`}`,
    `Розмір: ${product.size ?? 'невідомий — не вигадуй'}`,
    `Кольори в наявності: ${colours}`,
    `Фото: ${product.photoIds.length}`,
  ].filter((line) => line.length > 0).join('\n');
}
