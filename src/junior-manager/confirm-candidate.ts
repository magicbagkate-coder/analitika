import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';

import { CHECKING } from './answer-unknown-photo';
import { colourWord, photosOfColour } from './photo-menu';

const CONFIRM_TEXT = 'Ця модель? 🌸';

/**
 * The recognition was not sure, so nothing about the bag is a fact yet: she answered «Так, ця модель є» to a photo of Y9091-BL and named
 * the colours and the price group of Y9091 (owner's test, 2026-12-28). One photo and one question go out instead; without a photo a
 * manager names the bag.
 */
export function confirmCandidate(params: { reply: JuniorReply; candidate: Product }): JuniorReply {
  const { reply, candidate } = params;
  const shown = candidate.colours.flatMap((colour) => photosOfColour(candidate, colourWord(colour.variant)).slice(0, 1));
  const number = reply.photoNumbers.find((named) => shown.includes(named)) ?? shown[0];
  const empty = { ...reply, offers: [], question: '', sendOrderForm: false };
  if (number === undefined) return { ...empty, text: CHECKING, modelKey: '', photosArticle: '', photoNumbers: [], handoff: 'manager', handoffReason: `не уверена, что на фото клиентки ${candidate.key}: подскажите ей модель, наличие и цену` };
  return { ...empty, text: CONFIRM_TEXT, modelKey: candidate.key, photosArticle: candidate.key, photoNumbers: [number], handoff: 'none', handoffReason: '' };
}
