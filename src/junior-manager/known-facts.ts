import type { ConversationTexts } from './conversation-texts';

import { readBagKind } from './bag-kind';
import { COLOUR, SIZE } from './leading-question';

type FactKind = { label: string; said: RegExp };

/** What a client tells about herself once and expects to be remembered. */
const FACTS: FactKind[] = [
  { label: 'колір', said: COLOUR },
  { label: 'розмір і що має вміститись', said: SIZE },
  { label: 'для чого', said: /корпоратив|свят|весілл|день народж|подарун|подарок|робот|работ|навчан|учеб|універ|щодня|кожен день|каждый день|подорож|поїздк|мам[іиау]|доньк|доч[кц]|сестр|подру[гз]/i },
  { label: 'бюджет', said: /бюджет|до\s+\d{3,}|\d{3,}\s*(?:грн|гривень)|недорог|дешев|дорог/i },
  { label: 'оплата', said: /нал[ао]ж|накладен|накладн|при отриманн|при получен|передплат|предоплат|частинами|частями/i },
  { label: 'що сподобалось', said: /подоба|нрав|гарн|непоган|не погана|перш[аоу]|друг[аоу](?![а-яіїєґ])|трет[яюі]|підход|подход/i },
  { label: 'чого не хоче', said: /не подоба|не нрав|не хочу|не люблю|не треба|не потрібн|не підход|без\s+[а-яіїєґ]+/i },
];
const MAX_QUOTE = 120;
const MAX_ASKED = 6;
const QUESTION = /[^.!?\n\p{Extended_Pictographic}\uFE0F]+\?/gu;

const quote = (text: string): string => `«${text.length > MAX_QUOTE ? `${text.slice(0, MAX_QUOTE)}…` : text}»`;

/** After three backpacks «а сумка така є?» was answered about the backpacks (rehearsal, 2026-12-30). */
function describeKind(messages: string[]): string[] {
  const kind = readBagKind(messages.join(' / '));
  if (kind === null) return [];
  const before = readBagKind(messages.slice(1).join(' / '));
  const fact = kind === 'backpack' ? '— що шукає зараз: РЮКЗАК, не сумку' : '— що шукає зараз: СУМКУ, не рюкзак';
  return [before === null || before === kind ? fact : `${fact}. Щойно передумала: знайди нові через search_products і покажи їх в offers, про попередні не пиши`];
}

/**
 * A note before the talk itself: she named the colour in the first message, and three messages later was asked «чорний чи шоколадний?»
 * — «надо, чтобы она умела быть в контексте» (owner, 2026-12-29). Empty while there is nothing to remember.
 */
export function describeKnownFacts(said: ConversationTexts): string {
  const messages = said.client.split(' / ').filter((message) => message.length > 0);
  const facts = [...describeKind(messages), ...FACTS.flatMap(({ label, said: pattern }) => {
    const message = messages.find((text) => pattern.test(text));
    return message ? [`— ${label}: ${quote(message)}`] : [];
  })];
  const asked = said.shop.flatMap((text) => text.match(QUESTION) ?? []).map((question) => question.trim()).slice(0, MAX_ASKED);
  const lines = [
    ...(facts.length > 0 ? ['ЩО КЛІЄНТКА ВЖЕ СКАЗАЛА (останнє її слово важливіше за раніше; пам\'ятай це, спирайся на це у відповіді і НЕ перепитуй):', ...facts] : []),
    ...(asked.length > 0 ? [`ТИ ВЖЕ ПИТАЛА (вдруге тими самими словами не питай): ${asked.map(quote).join(', ')}`] : []),
  ];
  return lines.length > 0 ? `${lines.join('\n')}\n\n` : '';
}
