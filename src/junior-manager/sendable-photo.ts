import type { Product } from './shop-data.types';

/** Several bags in one shot: under «шоколадна» the grey one stood in front (2026-12-28). */
const GROUP_VIEW = 'group';

/**
 * The code-level guard behind the colour rule (owner, 2026-12-11: a blue bag went out in a list of black/brown): a tagged photo of a
 * colour we do not sell, or with no bag, is never sent. The inside of the bag (open, detail) may be of another colour, but an open-bag
 * shot only if the strong model confirmed it is this model (owner, 2026-12-11: «это другая модель»).
 */
export function isSendable(product: Product, number: number): boolean {
  const tag = product.photoTags?.[number - 1];
  if (!tag) return true;
  if (tag.view === GROUP_VIEW) return false;
  if (tag.view === 'open') return tag.sameModel === 'yes';
  if (tag.view === 'detail') return tag.colour !== 'NONE';
  return tag.colour !== 'OTHER' && tag.colour !== 'NONE';
}
