/** One article of «анализ по товару» → «отчет» (agent Валя): weekly sales, the stock column, reels dates. */
export type ProductWeekly = { article: string; name: string; weeks: Array<{ week: string; sold: number }>; stock: number | null; reels: number };

const WEEK = /^\d{1,2}([.,]\d{1,2})?-\d{1,2}[.,]\d{1,2}$/;

/** Header row 0 names the columns: week columns look like «02-08,12» or «24,11-01,12», the stock column starts with «остаток». */
export function parseProducts(rows: string[][]): { weeks: string[]; products: ProductWeekly[] } {
  const header = (rows[0] ?? []).map((cell) => cell.trim());
  const weekColumns = header.flatMap((cell, index) => (WEEK.test(cell) ? [index] : []));
  const stockColumn = header.findIndex((cell) => /^остаток/i.test(cell));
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
      weeks: weekColumns.map((index) => ({ week: header[index], sold: number(row[index]) })),
      stock: stockColumn >= 0 && (row[stockColumn] ?? '').trim() !== '' ? number(row[stockColumn]) : null,
      reels: reelsCells.filter((cell) => cell.trim() !== '').length,
    }];
  });
  return { weeks: weekColumns.map((index) => header[index]), products };
}
