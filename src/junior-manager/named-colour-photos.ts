import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';

import { colourWord, photosOfColour, sameColour } from './photo-menu';

type ColourName = { said: RegExp; code: RegExp };

/** How she names a colour to a client, and the colour word of 1С and of the photo tags. */
const NAMES: ColourName[] = [
  { said: /ч[оеё]рн/i, code: /BLACK/i },
  { said: /шокол|коричн|кавов/i, code: /COFFEE|CHOCO|BROWN/i },
  { said: /кремов/i, code: /CREAM/i },
  { said: /(^|[^а-яіїєґ])біл/i, code: /WHITE/i },
  { said: /беж/i, code: /BEIGE|APRICOT/i },
  { said: /(^|[^а-яіїєґ])сір|-сір/i, code: /GR[EA]Y/i },
  { said: /бордо|винн|червон/i, code: /RED|WINE|BORDO/i },
  { said: /зелен|олив|хакі/i, code: /GREEN|OLIVE|KHAKI/i },
  { said: /(^|[^а-яіїєґ])син|блакит/i, code: /BLUE/i },
];
const QUESTION_SENTENCE = /[^.!?\n]*\?/g;
const MAX_COLOURS = 4;

/**
 * «Який світлий Вам ближче — кремовий чи білий?» came with four photos of the cream one (owner's test, 2026-12-28): when her question
 * offers a choice of colours, each of them gets one photo. Null when the question names fewer than two colours in stock.
 */
export function photosOfNamedColours(params: { product: Product; reply: JuniorReply; isUnsent: (photoNumber: number) => boolean }): number[] | null {
  const { product, reply, isUnsent } = params;
  const question = `${(reply.text.match(QUESTION_SENTENCE) ?? []).join(' ')} ${reply.question ?? ''}`;
  const named = NAMES.filter((name) => name.said.test(question));
  const colours = product.colours.filter((colour) => colour.available > 0).map((colour) => colourWord(colour.variant));
  const chosen = named.flatMap((name) => colours.filter((colour) => name.code.test(colour)).slice(0, 1));
  const distinct = chosen.filter((colour, index) => chosen.findIndex((other) => sameColour(other, colour)) === index);
  if (distinct.length < 2) return null;
  return distinct.slice(0, MAX_COLOURS).flatMap((colour) => photosOfColour(product, colour).filter(isUnsent).slice(0, 1));
}
