import type { DynamicsTable } from './manager-dynamics.types';

import { callGemini } from '../gemini/gemini-api';

const SCHEMA = {
  type: 'object',
  properties: {
    period: { type: 'string' },
    title: { type: 'string' },
    columns: { type: 'array', items: { type: 'string' } },
    rows: { type: 'array', items: { type: 'object', properties: { manager: { type: 'string' }, values: { type: 'array', items: { type: 'string' } } }, required: ['manager', 'values'] } },
    doubts: { type: 'string' },
  },
  required: ['period', 'title', 'columns', 'rows', 'doubts'],
};

const TASK = [
  'Це скріншот звіту відділу продажів магазину сумок: показники по менеджерах (продажі в грошах, кількість, конверсія тощо).',
  'Перепиши таблицю ТОЧНО як на картинці, нічого не рахуй і не вигадуй:',
  '- period: період або дата звіту, як написано (порожньо, якщо немає);',
  '- title: заголовок звіту, якщо є;',
  '- columns: назви колонок з показниками (без колонки з ім’ям менеджера);',
  '- rows: по рядку на менеджера (або «Разом», якщо є підсумок): manager — ім’я як написано, values — значення в тому ж порядку, що columns, як написано (з пробілами, %, грн);',
  '- doubts: що прочитати важко або неможливо; порожньо, якщо все чітко.',
].join('\n');

/** Reads a screenshot of the managers' figures into a table (Gemini Hydrogen, ~1–5 cents a picture). */
export async function recognizeDynamics(params: { apiKey: string; model: string; image: Buffer; mimeType: string; caption: string }): Promise<DynamicsTable> {
  const response = await callGemini({
    apiKey: params.apiKey,
    model: params.model,
    request: {
      contents: [{ role: 'user', parts: [{ inline_data: { mime_type: params.mimeType, data: params.image.toString('base64') } }, { text: params.caption ? `${TASK}\nПідпис власниці до фото: ${params.caption}` : TASK }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA },
    },
  });
  const text = (response.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? '').join('');
  return checkTable(JSON.parse(text) as unknown);
}

/** The answer is checked field by field: a model's JSON is no type guarantee. */
export function checkTable(raw: unknown): DynamicsTable {
  const value = (raw ?? {}) as { [key: string]: unknown };
  const text = (field: unknown): string => (typeof field === 'string' ? field.trim() : '');
  const columns = Array.isArray(value.columns) ? value.columns.map(text) : [];
  const rows = (Array.isArray(value.rows) ? value.rows : []).flatMap((row) => {
    const item = (row ?? {}) as { manager?: unknown; values?: unknown };
    const manager = text(item.manager);
    return manager ? [{ manager, values: Array.isArray(item.values) ? item.values.map(text) : [] }] : [];
  });
  return { period: text(value.period), title: text(value.title), columns, rows, doubts: text(value.doubts) };
}

/** «12 345,50 грн» → 12345.5, «17,8%» → 17.8; empty when the cell holds no number. */
export function toNumber(cell: string): string {
  const cleaned = cell.replace(/\s|грн|uah|₴|%/gi, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(cleaned) ? String(Number(cleaned)) : '';
}
