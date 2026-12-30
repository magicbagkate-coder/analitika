const WITHOUT_MARKDOWN = /без\s+(?:ус[іи]х\s+|всяк[а-я]+\s+)?(?:уцін|уцен|нюанс|дефект|брак|вад)|не\s+(?:з\s+|с\s+)?(?:уцін|уцен)|(?:уцін|уцен)[а-яіїєґ]*\s+не\s+(?:треба|потріб|хоч|надо|нуж|ціка)/i;
const WANTS_CHEAPER = /уцін|уцен|знижк|зниж|скид|акці|акци|розпрод|распрод|дешев|недорог/i;

/** `none`: she does not want a bag with flaws; `last`: a full-price one goes first; `any`: she asks for discounts herself. */
export type MarkdownWish = 'none' | 'last' | 'any';

/**
 * On the very first «цікавить коричневі» three marked-down bags «з нюансами» went out, and the client asked «а без уцінок немає?»
 * (owner's test, 2026-12-30). `clientText` is newest first, « / » between the messages.
 */
export function readMarkdownWish(clientText: string): MarkdownWish {
  const latest = clientText.split(' / ').find((message) => WANTS_CHEAPER.test(message) || WITHOUT_MARKDOWN.test(message)) ?? '';
  if (WITHOUT_MARKDOWN.test(latest)) return 'none';
  return WANTS_CHEAPER.test(latest) ? 'any' : 'last';
}
