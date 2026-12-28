import { existsSync, readFileSync } from 'fs';

import type { GoldenAnswer, RealExchange } from './shop-data.types';

const isGolden = (item: Partial<GoldenAnswer>): item is GoldenAnswer => typeof item.client === 'string' && typeof item.answer === 'string' && item.answer.length > 0;

/** The ideal answers (Opus + the owner's corrections, 2026-12-23); the owner's own ones win among equally close. */
export function readGoldenAnswers(path: string): RealExchange[] {
  if (!existsSync(path)) return [];
  const items = JSON.parse(readFileSync(path, 'utf8')) as Partial<GoldenAnswer>[];
  return items.filter(isGolden).map((item) => ({ situation: item.situation ?? '', client: item.client, manager: item.answer, fromOrder: item.byOwner === true }));
}

export function describeGoldenAnswers(found: RealExchange[]): string {
  if (found.length === 0) return '';
  const lines = found.map((item) => `Клієнтка: ${item.client}\nТи: ${item.manager}`).join('\n\n');
  return [
    'ЕТАЛОННІ ВІДПОВІДІ НА СХОЖЕ (затвердила власниця). Візьми найближчу за змістом і відповідай так само за логікою, тоном і довжиною.',
    'Слова в дужках [ціна], [колір], [матеріал], [розмір] заміни фактами з картки моделі; [день відправки] — реченням з рядка «ВІДПРАВКА»; самих дужок клієнтці НЕ пиши. Немає факту в картці — пропусти його, не вигадуй.',
    '[+фото], [+анкета] — це дії (photoNumbers, sendOrderForm), [→ менеджер] — handoff=manager. Якщо потрібний факт є в картці, відповідай сама, без менеджера.',
    `${lines}\n\n`,
  ].join('\n');
}
