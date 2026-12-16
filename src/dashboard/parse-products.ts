/** One article of «анализ по товару» → «отчет» (agent Валя): weekly sales, the stock column, reels dates. */
export type ProductWeekly = { article: string; name: string; arrived: string | null; weeks: Array<{ week: string; sold: number }>; stock: number | null; reels: number };

const ARRIVAL = /^(\d{1,2})[./,](\d{1,2})[./,](\d{4})/;

/** «14/12/2026», «14.12.2026», «10,12,2026», also with a note after it → «2026-12-14»; anything else → null. */
function arrivalDate(cell: string | undefined): string | null {
  const match = ARRIVAL.exec((cell ?? '').trim());
  if (!match) return null;
  return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
}

const WEEK = /^\d{1,2}([.,]\d{1,2})?-\d{1,2}[.,]\d{1,2}$/;

/** Header row 0 names the columns: week columns look like «02-08,12» or «24,11-01,12», the stock column starts with «остаток», the arrival date column is «дата прих». */
export function parseProducts(rows: string[][]): { weeks: string[]; products: ProductWeekly[] } {
  const header = (rows[0] ?? []).map((cell) => cell.trim());
  const weekColumns = header.flatMap((cell, index) => (WEEK.test(cell) ? [index] : []));
  const stockColumn = header.findIndex((cell) => /^остаток/i.test(cell));
  const arrivalColumn = header.findIndex((cell) => /^дата прих/i.test(cell));
  const contentStart = header.findIndex((cell) => /ДАТА ВЫЛОЖЕННОГО КОНТЕНТА/i.test(cell));
  const contentEnd = header.findIndex((cell, index) => index > contentStart && /ДАТА выложеных постов/i.test(cell));
  const products = rows.slice(1).flatMap((row): ProductWeekly[] => {
    const article = (row[3] ?? '').trim();
    if (!article) return [];
    const number = (cell: string | undefined): number => Number((cell ?? '').replace(/\s/g, '')) || 0;
    const reelsCells = contentStart >= 0 ? row.slice(contentStart, contentEnd > contentStart ? contentEnd : undefined) : [];
    return [{
      article,
      name: (row[2] ?? '').replace(/,\s*шт$/, '').trim(),
      arrived: arrivalColumn >= 0 ? arrivalDate(row[arrivalColumn]) : null,
      weeks: weekColumns.map((index) => ({ week: header[index], sold: number(row[index]) })),
      stock: stockColumn >= 0 && (row[stockColumn] ?? '').trim() !== '' ? number(row[stockColumn]) : null,
      reels: reelsCells.filter((cell) => cell.trim() !== '').length,
    }];
  });
  return { weeks: weekColumns.map((index) => header[index]), products };
}
