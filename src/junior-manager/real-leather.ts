/** Embossing is a pattern: «тиснення під шкіру крокодила» stays. */
const LIKE_LEATHER = /\s*,?\s*(?:з |із )?(?:[а-яіїєґ]+(?:им|ою|ій|а|е)\s+)?(?:фактур|текстур|тисненн)[а-яіїєґ]*\s+під\s+шкіру(?!\s+(?:крокодил|рептил|пітон|змі|страус))/giu;
const FAKE_FORMS: [RegExp, string][] = [
  [/шкірозамінником|(?:еко-?|штучною )шкірою/giu, 'шкірою'],
  [/шкірозамінника|(?:еко-?|штучної )шкіри/giu, 'шкіри'],
  [/шкірозамінник|(?:еко-?|штучна )шкіра/giu, 'шкіра'],
  [/(?:еко-?|штучну )шкіру/giu, 'шкіру'],
  [/(шкір[аиоую]+)\s+або\s+\1/giu, '$1'],
];

const isLeather = (names: string[]): boolean => names.some((name) => /шкіра/i.test(name) && !/еко/i.test(name));

/** 1С says leather, the description made from photos said «фактура під шкіру», and the client read «кожзам» (owner's test, 2026-12-29). */
export function sayRealLeather(params: { text: string; names: string[] }): string {
  if (!isLeather(params.names)) return params.text;
  const real = params.text.replace(LIKE_LEATHER, (found) => (/^\s*,?\s*(?:з|із)\s/iu.test(found) ? ' з натуральної шкіри' : ' натуральна шкіра'));
  return FAKE_FORMS.reduce((text, [fake, word]) => text.replace(fake, word), real);
}
