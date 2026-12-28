import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';

import { SENTENCE_BREAK } from './drop-placeholders';
import { photoMark } from './plan-offers';
import { colourWord, photosOfColour } from './photo-menu';
import { pickVariedPhotos } from './varied-photos';

const PROMISE = /(надсилаю|відправляю|скидаю|тримайте|надішлю|ось)[^.!?\n]*(фото|знімк)/i;
/** «Підкажіть назву з допису, і я надішлю фото» waits for her answer: nothing is owed yet. */
const CONDITION = /підкажіть|напишіть|надішліть|скажіть/i;
const MAX_COLOURS = 4;

const isPromise = (sentence: string): boolean => PROMISE.test(sentence) && !CONDITION.test(sentence);

export const promisesPhoto = (text: string): boolean => text.split(/[.!?\n]+/).some(isPromise);

/** Takes the promise out when she is to ask first and send the photos after the answer. */
export const dropPhotoPromise = (text: string): string => text.split(SENTENCE_BREAK).filter((sentence) => !isPromise(sentence)).join(' ');

/** Photos for a promise that named no numbers: different shots of the only colour in stock, or one of each colour. */
export function photosForPromise(params: { product: Product; isSent: (photo: string) => boolean }): number[] {
  const { product, isSent } = params;
  const byColour = product.colours
    .filter((colour) => colour.available > 0)
    .map((colour) => ({ word: colourWord(colour.variant), numbers: photosOfColour(product, colourWord(colour.variant)).filter((number) => !isSent(photoMark(product, number))) }))
    .filter((colour) => colour.numbers.length > 0);
  if (byColour.length === 1) return pickVariedPhotos({ product, colour: byColour[0].word, isSent });
  return byColour.slice(0, MAX_COLOURS).map((colour) => colour.numbers[0]);
}

/** «Надсилаю фото» with nothing to send is a lie to the client (owner, 2026-12-28): a manager must send it, and is called. */
export function callManagerForPhotos(reply: JuniorReply): JuniorReply {
  const text = reply.text.replace(/надсилаю|відправляю|скидаю/gi, (word) => (word[0] === word[0].toUpperCase() ? 'Надішлю' : 'надішлю'));
  if (reply.handoff !== 'none') return { ...reply, text };
  return { ...reply, text, handoff: 'manager', handoffReason: 'пообещала фото, а в базе подходящих фото нет: пришлите их клиентке' };
}
