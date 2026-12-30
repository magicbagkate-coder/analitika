import type { JuniorReply } from '../claude/junior-reply-shared';

import { isVagueWish, laptopQuestion, leadingQuestionText, needsInches } from './leading-question-text';

export const COLOUR = /ч[оеё]рн|шокол|коричн|кавов|кофейн|бордо|винн|червон|красн|марсал|сір(а|у|ий|і|ого|ої|еньк)|сер(ая|ую|ый|ые|ого|ой)(?![а-яіїєґ])|беж|капуч|молочн|пудр|айвор|тауп|зелен|зелён|хакі|хаки|олив|син(я|ю|ій|і|ий|ь|е)|блакит|голуб|біл(а|у|ий|і|ого|ої)(?![а-яіїєґ])|бел(ая|ую|ый|ые|ого|ой)(?![а-яіїєґ])|руд(а|у|ий|і)(?![а-яіїєґ])|рыж|жовт|желт|жёлт|рожев|розов|фіолет|фиолет|золот|срібл|серебр|леопард|кольоров|цветн/i;
export const SIZE = /побільше|побольше|поменше|поменьше|[аa]\s?4|формат|документ|папк|ноут|велик|маленьк|невеличк|небольш|больш(ая|ую|ой|ие)|містк|вмест|вміст|вміщ|об['’]?[єе]мн|міні|мини|компакт|клатч|шоп+ер|крос+бод|через плече|на пояс|бананк|дорожн|подорож|поїздк|путешеств|\d\s?см(?![а-яіїєґ])/i;
/** Nothing to ask: she wants to see what there is, a discount, a price range, a certain model, or not a bag at all. */
const NO_QUESTION = /не знаю|без різниц|без разниц|будь-як|люб(ий|ої|у|ой|ую|ая)(?![а-яіїєґ])|все одно|все равно|байдуж|зниж|скид|акці|акци|розпрод|распрод|уцін|уцен|дешев|недорог|бюджет|грн|гривен|\d{3,}|гаман|кошел|парасол|зонт|ремен[іь](?![а-яіїєґ])/i;
const ASKED = /(кол[іь]|цвет|розмір|размер|невеличк|містк|ближче біла|ближче чорна)[^\n]*\?/i;

const DOES_NOT_KNOW = /не знаю|без різниц|без разниц|будь-як|все одно|все равно|байдуж|не пам['’]?ят|не помню/i;

type LeadingQuestionParams = { reply: JuniorReply; clientText: string; shopTexts: string[]; hasOffered: boolean; modelKnown: boolean };

export const askOnly = (reply: JuniorReply, question: string): JuniorReply => ({ ...reply, text: question, offers: [], question: '', modelKey: '', photosArticle: '', photoNumbers: [], handoff: 'none', handoffReason: '' });

/**
 * One question about the colour or the size before the first bags (owner, 2026-12-28: «ты же не будешь предлагать все, что у нас есть»).
 * The rule in the prompt was not enough: on «потрібна шоколадна сумка» she sent three bags at once, so the code asks instead of her.
 */
export function askBeforeOffering(params: LeadingQuestionParams): JuniorReply {
  const { reply, clientText } = params;
  const asksInches = needsInches(params) && !DOES_NOT_KNOW.test(clientText);
  const asksItself = reply.handoff === 'none' && reply.photosArticle.length === 0 && reply.text.includes('?') && (isVagueWish(clientText) || (asksInches && !/дюйм/i.test(reply.text)));
  if (((reply.offers ?? []).length === 0 && !asksItself) || params.modelKnown) return reply;
  if (asksInches) return askOnly(reply, laptopQuestion(COLOUR.test(clientText)));
  if (params.hasOffered) return reply;
  if (NO_QUESTION.test(clientText) || params.shopTexts.some((text) => ASKED.test(text))) return reply;
  const question = leadingQuestionText({ clientText, knowsColour: COLOUR.test(clientText), knowsSize: SIZE.test(clientText) });
  return question ? askOnly(reply, question) : reply;
}
