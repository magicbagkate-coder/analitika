import { reasonGroup } from './return-reasons';

/** One request of «Заказы 2н» → «Сервісне звернення» (the service manager). Client names and bank details are never read. */
export type ReturnCase = { date: string; kind: string; manager: string; models: string[]; price: number | null; reason: string; group: string };

const DATE = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/;
const LOOK: { [letter: string]: string } = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X', І: 'I' };
// A model code has a digit, Latin letters/digits joined by «-» or «.»; 1С codes «0C-00037302», barcodes and order numbers are not models.
const MODEL = /\b[A-Z]{0,4}[-.]?\d[A-Z0-9]*(?:[-.][A-Z0-9]+)*\b/g;

/** «Отказ», «Обмен», «Возврат» (also «автовозврат», «автоповернення»), «Ремонт»; anything else kept as written. */
function kindOf(cell: string): string {
  const text = cell.trim().toLowerCase();
  if (text.startsWith('отказ')) return 'Отказ';
  if (text.startsWith('обмен') || text.startsWith('обмін')) return 'Обмен';
  if (/возврат|повернен/.test(text)) return 'Возврат';
  if (text.startsWith('ремонт')) return 'Ремонт';
  return cell.trim();
}

/** Model codes named in the «Артикул сумки» cell, once each: «M1103-BL WINE, Y2116F COFFEE» → M1103-BL, Y2116F. */
export function modelsOf(cell: string): string[] {
  const latin = cell.toUpperCase().replace(/[АВЕКМНОРСТУХІ]/g, (letter) => LOOK[letter]);
  const found = (latin.match(MODEL) ?? []).filter((code) => code.length >= 3 && !/^0C-/.test(code) && !/^\d{6,}$/.test(code) && /[0-9]{2}/.test(code));
  return [...new Set(found)];
}

/** «грн.2 388,00» → 2388. */
const priceOf = (cell: string | undefined): number | null => {
  const match = /(\d[\d\s\u00a0]*)(?:[,.](\d{1,2}))?/.exec(cell ?? '');
  if (!match) return null;
  const value = Number(`${match[1].replace(/[\s\u00a0]/g, '')}.${match[2] ?? '0'}`);
  return value > 0 ? value : null;
};

/** Columns are found by their header names; rows without a date or a request type are skipped. */
export function parseReturns(rows: string[][]): ReturnCase[] {
  const header = (rows[0] ?? []).map((cell) => cell.trim().toLowerCase());
  const at = (start: string): number => header.findIndex((cell) => cell.startsWith(start));
  const columns = { date: at('дата обращения'), kind: at('статус обращения'), manager: at('менеджер'), article: at('артикул'), price: at('стоимость покупки'), reason: at('причина') };
  if (columns.date < 0 || columns.kind < 0) return [];
  return rows.slice(1).flatMap((row): ReturnCase[] => {
    const match = DATE.exec((row[columns.date] ?? '').trim());
    const kind = kindOf(row[columns.kind] ?? '');
    if (!match || !kind) return [];
    const reason = (row[columns.reason] ?? '').replace(/\s+/g, ' ').trim();
    return [{
      date: `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`,
      kind,
      manager: (row[columns.manager] ?? '').replace(/\s+/g, ' ').trim() || 'не указан',
      models: modelsOf(row[columns.article] ?? ''),
      price: priceOf(row[columns.price]),
      reason,
      group: reasonGroup(reason),
    }];
  });
}
