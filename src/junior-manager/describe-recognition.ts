import type { Identification } from '../claude/identify-task';
import type { Product } from './shop-data.types';

import { formatProductCard } from './format-product-card';

type RecognitionParams = { recognition: Identification | null; candidate: Product | null; seenBefore: string; knownKey: string };

/** What Alina is told about the client's photo: the fresh recognition, or what an earlier one saw when it did not find the bag. */
export function describeRecognition(params: RecognitionParams): string {
  const { recognition, candidate, seenBefore } = params;
  if (recognition && candidate) return `${recognition.text}\nКАРТКА КАНДИДАТА (не підтверджено, лише щоб показати 1 фото і спитати "Ця модель?"):\n${formatProductCard(candidate)}`;
  if (recognition) return recognition.text;
  if (!seenBefore) return '';
  // «Так, ця» about a candidate: which article and colour was on her photo is still needed, the instruction to ask is not.
  if (params.knownKey) return `РАНІШЕ НА ЇЇ ФОТО (розпізнано неточно; артикул і колір бери звідси, інші артикули з картки не змішуй): ${seenBefore.replace(/ДІЯ:[^]*$/, '').trim()}`;
  return `ПОПЕРЕДНЄ ФОТО (вже розпізнавали, моделі не знайшли): ${seenBefore}\nПросить схожі — шукай і пропонуй сумки ТОГО Ж типу, що на її фото.`;
}
