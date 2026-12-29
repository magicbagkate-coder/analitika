import { readInches, wantsLaptop } from './must-fit';
import { isFestive } from './occasion';

type WishKnown = { clientText: string; knowsColour: boolean; knowsSize: boolean };

const BACKPACK = /рюкзак/i;
const LIGHT = /світл|светл/i;
const DARK = /темн/i;
const OTHER_QUESTION = /доставк|відправ|отправ|оплат|цін|цен[аыу]|варт|скільки|сколько|адрес|гарант|магазин|обмін|обмен|поверн|возврат/i;

const PLAIN_COLOUR = 'Який колір розглядаєте?';
const LIGHT_COLOUR = 'Вам ближче біла, бежева чи світло-сіра?';
const DARK_COLOUR = 'Вам ближче чорна, шоколадна чи бордова?';
const BAG_SIZE = 'Який розмір Вам зручніше: невеличка через плече чи містка, щоб вміщались документи А4?';
const PARTY_SIZE = 'І що зручніше: клатч у руку чи невеличка через плече?';
const BACKPACK_SIZE = 'Який розмір зручніший: компактний міський чи місткий, щоб вміщався ноутбук?';
const BACKPACK_BOTH = 'Який колір Вам до душі і який розмір зручніший: компактний міський чи місткий, щоб вміщався ноутбук?';
const BAG_BOTH = 'Який колір Вам до душі і який розмір зручніший: невеличка чи містка?';

const LAPTOP_SIZE = 'На скільки дюймів у Вас ноутбук?';
const LAPTOP_BOTH = 'На скільки дюймів у Вас ноутбук і який колір розглядаєте?';

const OPENING = 'Підберу для Вас 🌸';
const PARTY_OPENING = 'На свято підберу щось особливе 💗';
const LIGHT_PARTY_OPENING = 'Світла сумочка на свято — дуже гарно 💗';

/** «Щось світле на корпоратив», with no other question in it: the language model's own wording was once ungrammatical (rehearsal, 2026-12-29). */
export const isVagueWish = (clientText: string): boolean => (LIGHT.test(clientText) || DARK.test(clientText) || isFestive(clientText)) && !OTHER_QUESTION.test(clientText);

/** «Світле» is half an answer: she is asked which light colour, not «який колір» (owner's test, 2026-12-29). */
function colourQuestion(clientText: string): string {
  if (LIGHT.test(clientText)) return LIGHT_COLOUR;
  if (DARK.test(clientText)) return DARK_COLOUR;
  return PLAIN_COLOUR;
}

function partyQuestion(params: WishKnown): string {
  const opening = LIGHT.test(params.clientText) && !params.knowsColour ? LIGHT_PARTY_OPENING : PARTY_OPENING;
  const colour = params.knowsColour ? '' : colourQuestion(params.clientText);
  const size = params.knowsSize ? '' : PARTY_SIZE;
  const asked = colour ? size : size.replace(/^І що/, 'Що');
  return [opening, colour, asked].filter((part) => part.length > 0).join(' ');
}

/** «Під ноутбук» is not a size yet: 14 and 17 inches are different bags (owner, 2026-12-29: «а размер ноута ты знать не хочешь?»). */
export const needsInches = (params: { clientText: string; shopTexts: string[] }): boolean =>
  wantsLaptop(params.clientText) && readInches(params.clientText) === null && !params.shopTexts.some((text) => /дюйм/i.test(text)) && !OTHER_QUESTION.test(params.clientText);

export const laptopQuestion = (knowsColour: boolean): string => `${OPENING} ${knowsColour ? LAPTOP_SIZE : LAPTOP_BOTH}`;

/** The question about what is still unknown, tied to what she has already said; null when both are known. */
export function leadingQuestionText(params: WishKnown): string | null {
  const { clientText, knowsColour, knowsSize } = params;
  if (knowsColour && knowsSize) return null;
  const isBackpack = BACKPACK.test(clientText);
  if (isFestive(clientText) && !isBackpack) return partyQuestion(params);
  if (knowsColour) return `${OPENING} ${isBackpack ? BACKPACK_SIZE : BAG_SIZE}`;
  const colour = colourQuestion(clientText);
  if (knowsSize) return `${OPENING} ${colour}`;
  if (colour !== PLAIN_COLOUR) return `${OPENING} ${colour} ${isBackpack ? BACKPACK_SIZE : BAG_SIZE}`;
  return `Підберу для Вас 💗 ${isBackpack ? BACKPACK_BOTH : BAG_BOTH}`;
}
