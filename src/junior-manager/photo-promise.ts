import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';

import { photoMark } from './plan-offers';
import { colourWord, photosOfColour } from './photo-menu';

const PROMISE = /(надсилаю|відправляю|скидаю|тримайте|надішлю|ось)[^.!?\n]*(фото|знімк)/i;
/** «Підкажіть назву з допису, і я надішлю фото» waits for her answer: nothing is owed yet. */
const CONDITION = /підкажіть|напишіть|надішліть|скажіть/i;
const PHOTOS_OF_ONE_COLOUR = 2;
const MAX_COLOURS = 4;

export const promisesPhoto = (text: string): boolean => text.split(/[.!?\n]+/).some((sentence) => PROMISE.test(sentence) && !CONDITION.test(sentence));

/** Photos for a promise that named no numbers: two of the only colour in stock, or one of each colour. */
export function photosForPromise(params: { product: Product; isSent: (photo: string) => boolean }): number[] {
  const { product, isSent } = params;
  const byColour = product.colours
    .filter((colour) => colour.available > 0)
    .map((colour) => photosOfColour(product, colourWord(colour.variant)).filter((number) => !isSent(photoMark(product, number))))
    .filter((numbers) => numbers.length > 0);
  if (byColour.length === 1) return byColour[0].slice(0, PHOTOS_OF_ONE_COLOUR);
  return byColour.slice(0, MAX_COLOURS).map((numbers) => numbers[0]);
}

/** «Надсилаю фото» with nothing to send is a lie to the client (owner, 2026-12-28): a manager must send it, and is called. */
export function callManagerForPhotos(reply: JuniorReply): JuniorReply {
  const text = reply.text.replace(/надсилаю|відправляю|скидаю/gi, (word) => (word[0] === word[0].toUpperCase() ? 'Надішлю' : 'надішлю'));
  if (reply.handoff !== 'none') return { ...reply, text };
  return { ...reply, text, handoff: 'manager', handoffReason: 'пообещала фото, а в базе подходящих фото нет: пришлите их клиентке' };
}
