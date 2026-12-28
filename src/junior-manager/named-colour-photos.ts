import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';

import { SENTENCE_BREAK } from './drop-placeholders';
import { colourWord, photosOfColour, sameColour } from './photo-menu';

type ColourName = { said: RegExp; code: RegExp };

/** How she names a colour to a client, and the colour word of 1С and of the photo tags. */
const NAMES: ColourName[] = [
  { said: /ч[оеё]рн/i, code: /BLACK/i },
  { said: /шокол|коричн|кавов/i, code: /COFFEE|CHOCO|BROWN/i },
  { said: /кремов/i, code: /CREAM/i },
  { said: /молочн/i, code: /MILK/i },
  { said: /(^|[^а-яіїєґ])біл/i, code: /^(?!.*MILK).*WHITE/i },
  { said: /беж/i, code: /BEIGE|APRICOT/i },
  { said: /(^|[^а-яіїєґ])сір|-сір/i, code: /GR[EA]Y/i },
  { said: /бордо|винн|червон/i, code: /RED|WINE|BORDO/i },
  { said: /зелен|олив|хакі/i, code: /GREEN|OLIVE|KHAKI/i },
  { said: /(^|[^а-яіїєґ])син|блакит/i, code: /BLUE/i },
];
const MAX_COLOURS = 4;

/** Her question with the sentence before it: «Є молочний, білий і чорний. Який Вам до душі?». */
function readChoice(reply: JuniorReply): string {
  const sentences = reply.text.split(SENTENCE_BREAK);
  const asked = sentences.flatMap((sentence, index) => (sentence.includes('?') ? [sentences[index - 1] ?? '', sentence] : []));
  const before = asked.length === 0 && reply.question ? [sentences[sentences.length - 1]] : [];
  return [...asked, ...before, reply.question ?? ''].join(' ');
}

export type ColourChoice = { askFirst: boolean; numbers: number[] };

/**
 * A choice of colours is shown whole or not at all. «Кремовий чи білий?» came with the cream one only, and a list of seven colours with
 * three photos: «если спросил цвет, чего не дождался ответа? а если решил отправить, почему не все?» (owner, 2026-12-28). `askFirst`: too
 * many colours, or some without a photo, so she waits for the answer. Null when fewer than two colours in stock are named.
 */
export function photosOfNamedColours(params: { product: Product; reply: JuniorReply; isUnsent: (photoNumber: number) => boolean }): ColourChoice | null {
  const { product, reply, isUnsent } = params;
  const choice = readChoice(reply);
  if (!choice.includes('?')) return null;
  const inStock = product.colours.filter((colour) => colour.available > 0).map((colour) => colourWord(colour.variant));
  const chosen = NAMES.filter((name) => name.said.test(choice)).flatMap((name) => inStock.filter((colour) => name.code.test(colour)).slice(0, 1));
  const colours = chosen.filter((colour, index) => chosen.findIndex((other) => sameColour(other, colour)) === index);
  if (colours.length < 2) return null;
  const photos = colours.map((colour) => photosOfColour(product, colour));
  if (colours.length > MAX_COLOURS || photos.some((numbers) => numbers.length === 0)) return { askFirst: true, numbers: [] };
  return { askFirst: false, numbers: photos.flatMap((numbers) => numbers.filter(isUnsent).slice(0, 1)) };
}
