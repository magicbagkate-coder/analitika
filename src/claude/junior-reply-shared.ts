import type Anthropic from '@anthropic-ai/sdk';

import { softenMissingPhrases } from './soften-missing-phrases';

export const REPLY_TOOL = 'send_reply';
export const IDENTIFY_TOOL = 'ask_claude_identify';
const MAX_TEXT_LENGTH = 1200;

export type JuniorHandoff = 'none' | 'order' | 'manager';
const HANDOFFS: JuniorHandoff[] = ['none', 'order', 'manager'];
export type JuniorReply = { text: string; modelKey: string; photosArticle: string; photoNumbers: number[]; sendOrderForm: boolean; handoff: JuniorHandoff; handoffReason: string };
export type ReplyInput = { text?: unknown; modelKey?: unknown; photosArticle?: unknown; photoNumbers?: unknown; sendOrderForm?: unknown; handoff?: unknown; handoffReason?: unknown };

/** What one turn tells the model about the conversation; the same words whichever model writes the reply (2026-12-14). */
export type TurnTaskParams = { identification: string; knownModel: string; similarReplies: string; transcript: string; greetingSent: boolean; lastClientText?: string };

export function buildTurnTask(params: TurnTaskParams): string {
  const known = params.knownModel ? `МОДЕЛЬ ЦІЄЇ РОЗМОВИ (визначена розпізнаванням або тобою раніше; ціна, кольори і номери фото — звідси):\n${params.knownModel}\n\n` : 'МОДЕЛЬ ЦІЄЇ РОЗМОВИ: ще не визначена. Питає про конкретну сумку з допису, відео чи попередньої переписки — модель НЕ вгадуй і фото НЕ надсилай (2026-12-14: бот назвав чужий рюкзак): спитай назву чи ціну з допису або попроси скрін. Підібрати варіанти з наявності за її побажаннями (тип, колір, бюджет) — можна.\n\n';
  // She once described a different bag from a screenshot on her own (2026-12-10): a photo is recognised by the strongest model first.
  const identified = params.identification
    ? `РОЗПІЗНАВАННЯ ФОТО КЛІЄНТКИ (сильна модель розпізнавання — головне джерело про сумку на фото):\n${params.identification}\nВиконуй ДІЮ з розпізнавання дослівно. Якщо Claude не впевнений і кандидатів немає — НЕ називай модель і НЕ надсилай фото: спитай клієнтку (назва чи ціна з допису) або handoff=manager.\n\n`
    : '';
  // Without this she wrote «Вітаю знову» right after the system's own greeting (2026-12-10).
  const greeting = params.greetingSent ? 'Привітання від Аліни і відеовізитку система надішле ПЕРЕД твоїм текстом — сама не вітайся.' : 'Ти вже віталась у цій розмові — не вітайся знову.';
  // A new screenshot once made the reply describe the bag and skip her question «яка вона в середині?» (2026-12-14).
  const question = params.lastClientText?.trim() ? `ОСТАННЄ ПОВІДОМЛЕННЯ КЛІЄНТКИ — відповідай САМЕ на нього, на кожне її питання, і лише потім пропонуй далі: «${params.lastClientText.trim()}»\n` : '';
  return `${identified}${known}${params.similarReplies}ПЕРЕПИСКА (старі зверху):\n${params.transcript}\n\n${question}${greeting}\nНапиши наступну відповідь клієнтці.`;
}

/** A tool call is not a type guarantee (2026-09-15 incident): every field is checked before anything is sent. */
export function parseJuniorReply(input: ReplyInput): JuniorReply {
  // Warehouse words from 1С are not for clients: «поцілуйчик» is a «фермуар» (owner, 2026-12-14).
  const raw = typeof input.text === 'string' ? input.text.trim().replace(/«?поцілуйчик[а-яіїєґ]*»?/gi, 'фермуар') : '';
  const text = softenMissingPhrases(raw);
  const handoff = HANDOFFS.find((value) => value === input.handoff) ?? 'none';
  if (text.length > MAX_TEXT_LENGTH) throw new Error('Junior manager reply is too long');
  if (text.length === 0 && handoff !== 'order') throw new Error('Junior manager reply is empty');
  return {
    text,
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
          text: { type: 'string', description: 'The message in Ukrainian, 1-3 short lines. Empty only when handoff is "order".' },
          modelKey: { type: 'string', description: 'Key (from search_products) of the model the client is choosing now, if you are sure; empty otherwise.' },
          photosArticle: { type: 'string', description: 'Model key from search_products whose photos to send after the text; empty for none.' },
          photoNumbers: { type: 'string', description: 'Numbers of 1-4 photos you looked at with view_photos, e.g. "2, 5"; empty for none.' },
          sendOrderForm: { type: 'boolean', description: 'True when the client agreed to buy: the order form follows the text.' },
          handoff: { type: 'string', enum: [...HANDOFFS], description: 'order = she filled in the form; manager = a person must take over; none = go on.' },
          handoffReason: { type: 'string', description: 'In Russian, for the owner: why the chat is handed over. Empty for none.' },
        },
        required: ['text', 'modelKey', 'photosArticle', 'photoNumbers', 'sendOrderForm', 'handoff', 'handoffReason'],
      },
    },
  ];
}
