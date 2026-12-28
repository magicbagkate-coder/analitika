import type Anthropic from '@anthropic-ai/sdk';

import type { ClientImage } from './claude-junior-manager.service';
import type { PhotoPreviews, ProductLookup, ResultBlocks } from './junior-goods-tools';

export const SUBMIT_IDENTIFICATION_TOOL = 'submit_identification';

/** What recognition found: the text for Alina, and the model key the code loads the card of (`sure` = exactly one model fits). */
export type Identification = { text: string; modelKey: string; sure: boolean };

export type IdentifyParams = { question: string; transcript: string; clientImages: ClientImage[]; lookup: ProductLookup; previews: PhotoPreviews; /** Bags whose photos look most like the client's picture (PictureSearchService). */ pictureCandidates?: ResultBlocks };

export type SubmitInput = { found?: unknown; modelKey?: unknown; colour?: unknown; reason?: unknown };

/** The answer when recognition ran out of steps: Alina must not guess. */
export const IDENTIFICATION_TIMED_OUT: Identification = { text: 'Claude не встиг визначити модель. ДІЯ: модель не називай — скажи, що уточниш саме цю модель, і handoff=manager.', modelKey: '', sure: false };

/** The picture search only suggests: a wrong bag among look-alikes must not be taken for the answer. */
const PICTURE_CANDIDATES_RULE = [
  'ПОЧНИ ЗВІДСИ. Вище, після фото клієнтки, є "Схожі за картинкою": сумки, чиї фото найбільше схожі на її фото. Це підказка, НЕ відповідь: правильної серед них може не бути.',
  'Порівняй кожну з фото клієнтки: замок і колір металу, як розкривається, підкладка, ручки, кути, фактура. Сумка на фото клієнтки може бути відкрита, збоку або частково за кадром.',
  'Явно підходить одна — звір її view_photos (є view="open") і відповідай. Є позначка "Не плутай" — перевір саме ці ознаки на фото клієнтки; якщо їх на ньому не видно, став found=false і назви обидві моделі. Жодна не підходить або є розмір чи назва в тексті на фото — шукай ще й словами, як нижче.',
].join('\n');

/** The task every recognising model gets, word for word, so Claude and Gemini are judged on the same request (owner, 2026-12-14). */
export function buildIdentifyTask(params: IdentifyParams): string {
  return [
    'Ти — експерт магазину сумок MagicBag. Менеджерка не може зрозуміти, яку сумку має на увазі клієнтка. Визнач модель з нашої наявності.',
    `Питання менеджерки: ${params.question}`,
    ...(params.pictureCandidates?.length ? [PICTURE_CANDIDATES_RULE] : []),
    '1) Прочитай усе на фото клієнтки: текст рілсу, розміри ("16/9,5/23 см"), ручку, ремінець, матеріал, ціну. Розмір шукай у search_products — це найнадійніше.',
    '2) Назви в 1С короткі: бочонок, трапец, клатч, лодочка, планшет, шопер, рюкзак, кісет, ділова; карм попереду, клапан, хлястик, застібка, поцілуйчик,',
    'пряжк, ланцюг, плетіння; шкіра, замш, текстиль, пітон, глянець, ламана шкіра; чорний, шоколад, бежевий, бордо, сірий, хакі, априкот. Зроби кілька пошуків.',
    'Назва в 1С часто не збігається з виглядом: сумка-кісет зі шнурком і плетеною ручкою там може зватися "планшет" (було: Y2695 не знайшли, бо шукали "кісет"). У картці є поле "Вигляд (з фото)" — шукай і за ним, кількома синонімами одразу.',
    'На першому кроці зроби 3 різні пошуки в одному кроці (вид, фактура/колір, деталь на кшталт ручки чи шнурка), не по одному.',
    '3) Подивись view_photos у кандидатів і порівняй форму, застібку, кишені, ручки, фактуру.',
    '4) Колір на скріншоті з телефону часто темніший: шоколад і темно-коричневий виглядають ЧОРНИМИ (було: шоколадну сумку назвали чорною).',
    'Якщо в наявності є кілька темних кольорів цієї моделі (чорний, шоколад, кава, бордо) — НЕ обирай сам: у colour перелічи їх усі і напиши, що колір треба уточнити.',
    '5) Розмір/версію (звичайна чи -L, велика) визначай лише за розмірами з тексту на скріншоті. Не роби висновків з того, що в сумку "влазить А5" чи щось інше.',
    'Якщо версій кілька і розміру не видно — назви обидві і напиши, що версію треба уточнити.',
    'ШВИДКО (клієнтка чекає): за один крок зроби 1-2 пошуки і подивись фото 1-2 кандидатів одночасно, на другому кроці — submit_identification.',
    '7) Фото для клієнтки підбирати НЕ треба: система сама візьме розмічені фото її кольору. Твоє завдання — лише модель і колір.',
    'Щоб звірити, view_photos вміє фільтр: view_photos(article, colour) чи (article, view="front") — не гортай 80 фото підряд.',
    '6) Перевір УСІ схожі кандидати (той самий вид, фактура, колір), а не перший. found=true лише якщо підходить РІВНО ОДНА модель і її відрізняють видимі деталі',
    '(застібка, клапан, ручки, кишені, текст рілсу). Підходять дві чи більше — found=false, у modelKey найсхожішу, у reason перелічи всіх кандидатів і чим вони різняться',
    '(було: на одному скріншоті тричі називали різні моделі).',
    '',
    `ПЕРЕПИСКА:\n${params.transcript}`,
  ].join('\n');
}

export function buildSubmitTool(): Anthropic.Tool {
  return {
    name: SUBMIT_IDENTIFICATION_TOOL,
    description: 'The identified model, or that it is not clear.',
    input_schema: {
      type: 'object',
      properties: {
        found: { type: 'boolean' },
        modelKey: { type: 'string', description: 'Model key from search_products; empty if not found.' },
        colour: { type: 'string', description: 'Variant from stock that matches the client photo, e.g. "Q6185 COFFEE".' },
        reason: { type: 'string', description: 'In Ukrainian, short: why this model, or what is missing.' },
      },
      required: ['found', 'modelKey', 'colour', 'reason'],
    },
  };
}

/** Turns the submitted answer into what Alina reads; every field is checked, a model's tool call is no type guarantee. */
export function describeIdentification(input: SubmitInput): Identification {
  const reason = typeof input.reason === 'string' ? input.reason : '';
  const best = typeof input.modelKey === 'string' ? input.modelKey.trim() : '';
  // Several look-alikes: a good manager shows the likeliest one and asks — the client confirms, nobody guesses (2026-12-10).
  if (input.found !== true && best) {
    return { text: `Claude не впевнений, кандидати: ${reason} ДІЯ: модель НЕ називай і НЕ описуй. Надішли 1 фото спереду найсхожішої (номер — з картки кандидата нижче) і спитай коротко: "Ця модель? 🌸".`, modelKey: best, sure: false };
  }
  if (input.found !== true || !best) return { text: `Claude не впевнений: ${reason}`, modelKey: '', sure: false };
  const colour = typeof input.colour === 'string' ? input.colour : '';
  // Only the colour field decides: a reason saying "the price must be checked" once blocked a sure colour (2026-12-10).
  const unsure = /[;,]|уточн/i.test(colour);
  // Alina once named the colour anyway after the identifier said it was unclear (2026-12-10): the action is spelled out.
  const action = unsure ? ' ДІЯ: колір/версію НЕ називай — спитай клієнтку, який з варіантів у наявності їй до душі.' : '';
  // Photos are no longer picked here: the card below lists them per colour from the photo tags (2026-12-11).
  return { text: `Claude визначив модель: ${best}${colour ? `, колір на фото клієнтки: ${colour}` : ''}. ${reason}${action} Фото — номери з картки моделі нижче, за її кольором.`, modelKey: best, sure: true };
}
