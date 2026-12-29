import type { Product, ProductColour } from './shop-data.types';

import { describeMarkdown } from './markdown-price';
import { describeCapacity } from './must-fit';
import { formatPhotoMenu } from './photo-menu';
import { describeProductionCountry } from './production-country';

/** The 1С name of the variant without its trailing code: its colour word is what the client hears («т.капучино», not "абрикосовий"). */
function describeColourName(colour: ProductColour): string {
  if (!colour.name) return '';
  const words = colour.name.replace(colour.variant, '').trim();
  return words ? ` [у 1С: ${words}]` : '';
}

/** Himawari backpacks are water-repellent textile, not plain «текстиль» as 1С names them (owner, 2026-12-16). */
const HIMAWARI_MATERIAL = 'Матеріал: водовідштовхувальний текстиль (так і кажи клієнтці, не просто «текстиль»)';
const isHimawari = (product: Product): boolean => [product.title, ...product.names].some((name) => /HIMAWARI/i.test(name));

const articleOf = (colour: ProductColour): string => colour.variant.trim().split(/\s+/)[0];

/** Y9091 and Y9091-BL share photos, but the leather and the price differ: their colours were told as one bag's (owner's test, 2026-12-28). */
function describeArticles(product: Product): string {
  const articles = [...new Set(product.colours.map(articleOf))];
  if (articles.length < 2) return '';
  return `УВАГА, у картці РІЗНІ артикули: ${articles.join(', ')}. Це різні сумки (шкіра, розмір чи ціна). Називай кольори і ціну лише того артикула, що на фото клієнтки; не зрозуміло, який, — спитай, показавши фото.`;
}

/** One product as the agent reads it in a search result: only facts from the stock, price and size files. */
export function formatProductCard(product: Product): string {
  const pricesDiffer = new Set(product.colours.map((colour) => colour.price).filter((price) => price !== undefined)).size > 1;
  const colours = product.colours.length === 0
    ? 'немає в наявності'
    : product.colours.map((colour) => `${colour.variant}${describeColourName(colour)} (${colour.available} шт)${pricesDiffer && colour.price ? ` — ${colour.price} грн` : ''}${colour.salePrice ? ` — акція -50% на останню одиницю: ${colour.salePrice} грн` : ''}${describeMarkdown(colour)}`).join('; ');
  const priceLine = pricesDiffer ? 'Ціна: різна за кольорами — дивись у списку кольорів' : product.price === null ? 'Ціна: невідома — називай лише ціну, яку магазин уже написав у цій переписці саме про цю модель; інакше "уточню" і handoff=manager' : `Ціна: ${product.price} грн`;
  return [
    `Ключ моделі: ${product.key}`,
    product.title ? `Назва: ${product.title}` : '',
    product.names.length > 0 ? `З 1С: ${product.names.slice(0, 3).join(' | ')}` : '',
    priceLine,
    product.look ? `Вигляд (з фото): ${product.look}` : '',
    product.features ? `Особливості (з сайту магазину): ${product.features}` : '',
    isHimawari(product) ? HIMAWARI_MATERIAL : '',
    describeProductionCountry(product),
    `Розмір: ${product.size ?? 'невідомий — не вигадуй'}`,
    describeCapacity(product),
    describeArticles(product),
    `Кольори в наявності: ${colours}`,
    formatPhotoMenu(product),
    product.photoIds.length === 0 && product.recognitionFiles?.length ? `Є ${product.recognitionFiles.length} фото з приходу ТІЛЬКИ для розпізнавання (view_photos їх покаже; клієнтці не надсилати)` : '',
  ].filter((line) => line.length > 0).join('\n');
}
