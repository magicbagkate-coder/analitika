const SMOOTH = '(?<![\\p{L}])гладк(?:а|ої|ою|у|ий|ого|им)';
const GRAINED = 'зернист|під зерно|дрібн[а-яіїєґ]+ зерн';
/** Up to three words between «гладка» and the grain: «гладка шкіра із зернистою фактурою». */
const SMOOTH_THEN_GRAINED = new RegExp(`${SMOOTH}\\s*,?\\s+(?=(?:[\\p{L}'’]+[\\s,]+){0,3}(?:${GRAINED}))`, 'giu');
const GRAINED_THEN_SMOOTH = new RegExp(`((?:${GRAINED})[\\p{L}]*)(?:\\s*,\\s*|\\s+(?:і|й|та)\\s+|\\s+)${SMOOTH}(?=\\s+шкір)`, 'giu');

/** Leather is either smooth or grained: «м'яка гладка шкіра із зернистою фактурою» (owner's test, 2026-12-30). The grain is what the photo shows. */
export const sayOneTexture = (text: string): string => text.replace(SMOOTH_THEN_GRAINED, '').replace(GRAINED_THEN_SMOOTH, '$1');
