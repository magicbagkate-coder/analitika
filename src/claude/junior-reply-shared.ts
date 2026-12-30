import type Anthropic from '@anthropic-ai/sdk';

import type { BagKind } from '../junior-manager/bag-kind';
import type { MarkdownWish } from '../junior-manager/markdown-wish';
import type { JuniorOffer } from './junior-offers';

import { describeDispatch } from './dispatch-day';
import { cleanClientText, OFFERS_SCHEMA, parseOffers } from './junior-offers';

export const REPLY_TOOL = 'send_reply';
export const IDENTIFY_TOOL = 'ask_claude_identify';
const MAX_TEXT_LENGTH = 1200;

export type JuniorHandoff = 'none' | 'order' | 'manager';
const HANDOFFS: JuniorHandoff[] = ['none', 'order', 'manager'];
/** With offers, `text` opens the answer, each offer follows with its photo, and `question` closes it. */
/** How the client chose to pay; without it the order form asks her. */
export type OrderPayment = 'full' | 'on-delivery';
/** The sides in cm a bag must have for what she carries; `inches` of her laptop when it is one. */
export type FitNeed = { long: number; short: number; inches?: number; /** She said only «містка»: a bag without a known size counts when its name or look says it is big. */ isRoomy?: boolean; /** She asked for a small one: the sides are the largest allowed. */ isSmall?: boolean };
export type JuniorReply = { text: string; offers?: JuniorOffer[]; /** Set by the code: she needs a bag for a party. */ isFestive?: boolean; /** Set by the code: she wants to wear it on the shoulder, the photo must show the strap. */ onShoulder?: boolean; /** Set by the code: she asks about the size, the open bag is shown with the answer. */ showInside?: boolean; /** Set by the code: what the suggested bags must hold. */ mustFit?: FitNeed; /** Set by the code: whether a marked-down bag may be suggested. */ markdown?: MarkdownWish; /** Set by the code: a backpack or a bag, by her latest word. */ kind?: BagKind | null; /** Set by the code: she named several colours or asks about colours. */ comparesColours?: boolean; question?: string; modelKey: string; photosArticle: string; photoNumbers: number[]; sendOrderForm: boolean; payment?: OrderPayment; handoff: JuniorHandoff; handoffReason: string };
export type ReplyInput = { text?: unknown; offers?: unknown; question?: unknown; modelKey?: unknown; photosArticle?: unknown; photoNumbers?: unknown; sendOrderForm?: unknown; handoff?: unknown; handoffReason?: unknown };

/** What one turn tells the model about the conversation; the same words whichever model writes the reply (2026-12-14). */
export type TurnTaskParams = { identification: string; knownModel: string; similarReplies: string; transcript: string; greetingSent: boolean; lastClientText?: string; offeredModels?: string };

export function buildTurnTask(params: TurnTaskParams): string {
  const known = params.knownModel ? `МОДЕЛЬ ЦІЄЇ РОЗМОВИ (визначена розпізнаванням або тобою раніше; ціна, кольори і номери фото — звідси):\n${params.knownModel}\n\n` : 'МОДЕЛЬ ЦІЄЇ РОЗМОВИ: ще не визначена. Питає про конкретну сумку з допису, відео чи попередньої переписки — модель НЕ вгадуй і фото НЕ надсилай (2026-12-14: бот назвав чужий рюкзак): спитай назву чи ціну з допису або попроси скрін. Підібрати варіанти з наявності за її побажаннями (тип, колір, бюджет) — можна.\n\n';
  // Without the cards she would not know which bag «а замшева?» is about (2026-12-28).
  const offered = params.offeredModels ? `ТИ ВЖЕ ЗАПРОПОНУВАЛА В ЦІЙ РОЗМОВІ (картки; клієнтка обирає з них — її слова «ця», «друга», «замшева» про них):\n${params.offeredModels}\n\n` : '';
  // She once described a different bag from a screenshot on her own (2026-12-10): a photo is recognised by the strongest model first.
  const identified = params.identification
    ? `РОЗПІЗНАВАННЯ ФОТО КЛІЄНТКИ (сильна модель розпізнавання — головне джерело про сумку на фото):\n${params.identification}\nВиконуй ДІЮ з розпізнавання дослівно. Якщо Claude не впевнений і кандидатів немає — НЕ називай модель і НЕ надсилай фото, НЕ питай назву, ціну, колір чи розмір: "Уточню для Вас саме цю модель і одразу напишу 🌸" і handoff=manager.\n\n`
    : '';
  // Without this she wrote «Вітаю знову» right after the system's own greeting (2026-12-10).
  const greeting = params.greetingSent ? 'Привітання від Аліни і відеовізитку система надішле ПЕРЕД твоїм текстом — сама не вітайся.' : 'Ти вже віталась у цій розмові — не вітайся знову.';
  // A new screenshot once made the reply describe the bag and skip her question «яка вона в середині?» (2026-12-14).
  const question = params.lastClientText?.trim() ? `ОСТАННЄ ПОВІДОМЛЕННЯ КЛІЄНТКИ — відповідай САМЕ на нього, на кожне її питання, і лише потім пропонуй далі: «${params.lastClientText.trim()}»\n` : '';
  return `${identified}${known}${offered}${params.similarReplies}ПЕРЕПИСКА (старі зверху):\n${params.transcript}\n\n${describeDispatch(new Date())}\n${question}${greeting}\nНапиши наступну відповідь клієнтці.`;
}

/** A tool call is not a type guarantee (2026-09-15 incident): every field is checked before anything is sent. */
export function parseJuniorReply(input: ReplyInput): JuniorReply {
  const text = cleanClientText(typeof input.text === 'string' ? input.text : '');
  const offers = parseOffers(input.offers);
  const handoff = HANDOFFS.find((value) => value === input.handoff) ?? 'none';
  if (text.length > MAX_TEXT_LENGTH) throw new Error('Junior manager reply is too long');
  if (text.length === 0 && offers.length === 0 && handoff !== 'order') throw new Error('Junior manager reply is empty');
  return {
    text,
    offers,
    question: cleanClientText(typeof input.question === 'string' ? input.question : ''),
    modelKey: typeof input.modelKey === 'string' ? input.modelKey.trim() : '',
    photosArticle: typeof input.photosArticle === 'string' ? input.photosArticle.trim() : '',
    photoNumbers: (String(input.photoNumbers ?? '').match(/\d+/g) ?? []).map(Number).filter((n) => n >= 1).slice(0, 4),
    sendOrderForm: input.sendOrderForm === true,
    handoff,
    handoffReason: typeof input.handoffReason === 'string' ? input.handoffReason.trim() : '',
  };
}

export function buildJuniorReplyTools(): Anthropic.Tool[] {
  return [
    {
      name: IDENTIFY_TOOL,
      description: 'You cannot tell which bag the client means (screenshot, photo, reel): the strongest model sees her photos, searches and compares, and names the model or says it is not sure. Use BEFORE handing over to a manager.',
      input_schema: { type: 'object', properties: { question: { type: 'string', description: 'What is unclear, in Ukrainian.' } }, required: ['question'] },
    },
    {
      name: REPLY_TOOL,
      description: 'The next answer to the client. Call exactly once, at the end.',
      input_schema: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'The message in Ukrainian, 1-3 short lines. With offers: one short opening line, without the bags themselves and without their number (a bag with no photo is dropped). Empty only when handoff is "order".' },
          offers: OFFERS_SCHEMA,
          question: { type: 'string', description: 'Only with offers: one short question sent after the last photo, e.g. "Яка Вам ближче? 🌸". Empty otherwise.' },
          modelKey: { type: 'string', description: 'Key (from search_products) of the model the client is choosing now, if you are sure; empty otherwise.' },
          photosArticle: { type: 'string', description: 'The ONE bag already chosen or being discussed, whose photos to send after the text; empty for none. New suggestions go to offers instead.' },
          photoNumbers: { type: 'string', description: 'Numbers of 1-4 photos you looked at with view_photos, e.g. "2, 5"; empty for none.' },
          sendOrderForm: { type: 'boolean', description: 'True when the client agreed to buy: the order form follows the text.' },
          handoff: { type: 'string', enum: [...HANDOFFS], description: 'order = she filled in the form; manager = a person must take over; none = go on.' },
          handoffReason: { type: 'string', description: 'In Russian, for the owner: why the chat is handed over. Empty for none.' },
        },
        required: ['text', 'offers', 'question', 'modelKey', 'photosArticle', 'photoNumbers', 'sendOrderForm', 'handoff', 'handoffReason'],
      },
    },
  ];
}
