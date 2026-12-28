import type { JuniorReply } from '../claude/junior-reply-shared';

const COLOUR = /ч[оеё]рн|шокол|коричн|кавов|кофейн|бордо|винн|червон|красн|марсал|сір(а|у|ий|і|ого|ої|еньк)|сер(ая|ую|ый|ые|ого|ой)(?![а-яіїєґ])|беж|капуч|молочн|пудр|айвор|тауп|зелен|зелён|хакі|хаки|олив|син(я|ю|ій|і|ий|ь|е)|блакит|голуб|біл(а|у|ий|і|ого|ої)(?![а-яіїєґ])|бел(ая|ую|ый|ые|ого|ой)(?![а-яіїєґ])|руд(а|у|ий|і)(?![а-яіїєґ])|рыж|жовт|желт|жёлт|рожев|розов|фіолет|фиолет|золот|срібл|серебр|леопард|кольоров|цветн/i;
const SIZE = /[аa]\s?4|формат|документ|папк|ноут|велик|маленьк|невеличк|небольш|больш(ая|ую|ой|ие)|містк|вмест|вміст|вміщ|об['’]?[єе]мн|міні|мини|компакт|клатч|шоп+ер|крос+бод|через плече|на пояс|бананк|дорожн|подорож|поїздк|путешеств|\d\s?см(?![а-яіїєґ])/i;
/** Nothing to ask: she wants to see what there is, a discount, a price range, a certain model, or not a bag at all. */
const NO_QUESTION = /не знаю|без різниц|без разниц|будь-як|люб(ий|ої|у|ой|ую|ая)(?![а-яіїєґ])|все одно|все равно|байдуж|зниж|скид|акці|акци|розпрод|распрод|уцін|уцен|дешев|недорог|бюджет|грн|гривен|\d{3,}|гаман|кошел|парасол|зонт|ремен[іь](?![а-яіїєґ])/i;
const ASKED = /(кол[іь]|цвет|розмір|размер|невеличк|містк)[^\n]*\?/i;
const BACKPACK = /рюкзак/i;

const ASK_COLOUR = 'Підберу для Вас 🌸 Який колір розглядаєте?';
const ASK_SIZE = 'Підберу для Вас 🌸 Який розмір Вам зручніше: невеличка через плече чи містка, щоб вміщались документи А4?';
const ASK_BOTH = 'Підберу для Вас 💗 Який колір Вам до душі і який розмір зручніший: невеличка чи містка?';
const ASK_BACKPACK_SIZE = 'Підберу для Вас 🌸 Який розмір зручніший: компактний міський чи місткий, щоб вміщався ноутбук?';
const ASK_BACKPACK_BOTH = 'Підберу для Вас 💗 Який колір Вам до душі і який розмір зручніший: компактний міський чи місткий, щоб вміщався ноутбук?';

function chooseQuestion(clientText: string): string | null {
  const isBackpack = BACKPACK.test(clientText);
  const knowsSize = SIZE.test(clientText);
  if (COLOUR.test(clientText)) {
    if (knowsSize) return null;
    return isBackpack ? ASK_BACKPACK_SIZE : ASK_SIZE;
  }
  if (knowsSize) return ASK_COLOUR;
  return isBackpack ? ASK_BACKPACK_BOTH : ASK_BOTH;
}

type LeadingQuestionParams = { reply: JuniorReply; clientText: string; shopTexts: string[]; hasOffered: boolean; modelKnown: boolean };

/**
 * One question about the colour or the size before the first bags (owner, 2026-12-28: «ты же не будешь предлагать все, что у нас есть»).
 * The rule in the prompt was not enough: on «потрібна шоколадна сумка» she sent three bags at once, so the code asks instead of her.
 */
export function askBeforeOffering(params: LeadingQuestionParams): JuniorReply {
  const { reply, clientText } = params;
  if ((reply.offers ?? []).length === 0 || params.hasOffered || params.modelKnown) return reply;
  if (NO_QUESTION.test(clientText) || params.shopTexts.some((text) => ASKED.test(text))) return reply;
  const question = chooseQuestion(clientText);
  return question ? { ...reply, text: question, offers: [], question: '', modelKey: '', photosArticle: '', photoNumbers: [], handoff: 'none', handoffReason: '' } : reply;
}
