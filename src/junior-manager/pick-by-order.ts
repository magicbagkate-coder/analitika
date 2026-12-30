const NAMES = ['перша', 'друга', 'третя'];

/** «-20% на другу сумку» is about the discount, «подруга» is a friend. */
const FIRST = /(?<![\p{L}])(?<!на )(?:перш(?:а|у|ої|ий)|перв(?:ая|ую|ой|ый))(?!\p{L})/iu;
const SECOND = /(?<![\p{L}])(?<!на )(?:друг(?:а|у|ої|ий)|втор(?:ая|ую|ой))(?!\p{L})/iu;
const THIRD = /(?<![\p{L}])(?<!на )(?:трет(?:я|ю|ьої|ій)|трет(?:ья|ью|ьей|ий))(?!\p{L})/iu;
const LAST = /(?<![\p{L}])(?<!на )(?:останн(?:я|ю|ьої|ій)|последн(?:яя|юю|ей|ий))(?!\p{L})/iu;

/** The order of the bags shown last, for the language model. */
export function describeOrder(shown: string[]): string {
  const order = shown.map((key, index) => `${NAMES[index]} — ${key}`).join(', ');
  return order.length > 0 ? `ОСТАННІ ПОКАЗАНІ СУМКИ ПО ПОРЯДКУ: ${order}. Її «перша», «друга», «остання» — саме про цей порядок.` : '';
}

/** Said when the code already knows which bag she means. */
export const describePicked = (key: string): string =>
  `Її «перша», «друга», «третя» чи «остання» в цьому повідомленні — це ${key} (картка вище, МОДЕЛЬ ЦІЄЇ РОЗМОВИ). Відповідай лише про неї, modelKey ${key}; про інші показані сумки не пиши.`;

/**
 * Which of the bags shown last «друга гарна» means; '' when she names none or several. Left to the language model, it was taken for the
 * second bag of an earlier message (rehearsal, 2026-12-30).
 */
export function pickByOrder(params: { text: string; shown: string[] }): string {
  const { text, shown } = params;
  const named = [[FIRST, shown[0]] as const, [SECOND, shown[1]] as const, [THIRD, shown[2]] as const, [LAST, shown[shown.length - 1]] as const];
  const picked = new Set(named.filter(([pattern]) => pattern.test(text)).map(([, key]) => key ?? ''));
  return picked.size === 1 ? [...picked][0] : '';
}
