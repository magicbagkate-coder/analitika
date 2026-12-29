import type { JuniorReply } from '../claude/junior-reply-shared';
import type { ColourFamily } from './offer-colour';

import { SENTENCE_BREAK } from './drop-placeholders';
import { SIZE } from './leading-question';
import { leadingQuestionText } from './leading-question-text';
import { readInches } from './must-fit';
import { colourFamilies } from './offer-colour';
import { likesBag } from './soften-early-close';

const ASKS_COLOUR = /кол[іь]?о?р|відтін/i;
const ASKS_SIZE = /який розмір|якого розміру|невеличк[а-яіїєґ]* чи|чи містк/i;
const ASKS_INCHES = /дюйм/i;
/** «Як Вам такий розмір?» is about something new and stays. */
const ASKS_LIKING = /як вам (?:ця|цей|така|такий варіант|вона|він)(?![а-яіїєґ])/i;
const RECENT_MESSAGES = 3;
const ABOUT_COLOURS = /кол[іь]?о?р|цвет|відтін|оттен|(^|[^а-яіїєґ])інш/i;
const EXCLUDED = /(?:^|\s)(?:не|крім|кроме|без)\s+\S+/gi;
const ABSENT = /немає|нема(?![а-яіїєґ])|закінчи/i;
const LONE_EMOJI = /^[\s\p{Extended_Pictographic}\uFE0F]+/u;
const EMOJI_ROW = /(\p{Extended_Pictographic}\uFE0F?)(?:\s+\p{Extended_Pictographic}\uFE0F?)+/gu;
const NEXT_STEP = 'Вам підходить такий варіант? 🌸';

type KnownQuestionParams = { reply: JuniorReply; clientText: string; lastClientText: string; shopTexts: string[]; bagKnown: boolean };

/** The colour she named last; one of several («чорна чи шоколадна») is not a choice yet. */
function chosenColour(clientText: string): ColourFamily | null {
  const named = clientText.split(' / ').map((message) => colourFamilies(message.replace(EXCLUDED, ' '))).find((families) => families.length > 0);
  return named?.length === 1 ? named[0] : null;
}

/** «Чорної вже немає», but not «знижки немає». */
const saysSoldOut = (text: string): boolean => text.split(SENTENCE_BREAK).some((sentence) => ABSENT.test(sentence) && colourFamilies(sentence).length > 0);

/** Whether her own words already answer this question. */
function isAnswered(params: { question: string; replyText: string; clientText: string; lastClientText: string }): boolean {
  const { question, clientText } = params;
  if (!question.includes('?')) return false;
  if (ASKS_INCHES.test(question)) return readInches(clientText) !== null;
  if (ASKS_LIKING.test(question)) return clientText.split(' / ').slice(0, RECENT_MESSAGES).some(likesBag);
  const asked = colourFamilies(question);
  if (asked.length === 0 && ASKS_SIZE.test(question) && !ASKS_COLOUR.test(question)) return SIZE.test(clientText);
  const colour = chosenColour(clientText);
  // Her colour is sold out, or she asks which others there are: then the question is a fair one.
  if (!colour || saysSoldOut(params.replyText) || ABOUT_COLOURS.test(params.lastClientText)) return false;
  return (asked.length === 0 && ASKS_COLOUR.test(question)) || (asked.length > 1 && asked.includes(colour));
}

/** «Чорна є?» — and three messages later «чорний чи шоколадний?»: «это выглядит как невнимательность» (owner, 2026-12-29). */
export function dropKnownQuestion(params: KnownQuestionParams): JuniorReply {
  const { reply, clientText, lastClientText } = params;
  if (reply.handoff !== 'none' || reply.sendOrderForm || (reply.offers ?? []).length > 0) return reply;
  const isKnown = (question: string): boolean => isAnswered({ question, replyText: reply.text, clientText, lastClientText });
  const sentences = reply.text.split(SENTENCE_BREAK);
  const kept = sentences.filter((sentence) => !isKnown(sentence));
  const question = isKnown(reply.question ?? '') ? '' : reply.question;
  if (kept.length === sentences.length && question === reply.question) return reply;
  const text = kept.join(' ').replace(LONE_EMOJI, '').replace(EMOJI_ROW, '$1');
  // No bag is being discussed yet: what is still unknown is asked instead.
  const nextQuestion = params.bagKnown ? null : leadingQuestionText({ clientText, knowsColour: true, knowsSize: SIZE.test(clientText) });
  if (!params.bagKnown) return nextQuestion ? { ...reply, question: '', text: `${text} ${nextQuestion}`.trim() } : reply;
  const needsNextStep = !text.includes('?') && !question && !params.shopTexts.some((said) => said.includes(NEXT_STEP));
  return { ...reply, question, text: needsNextStep || text.length === 0 ? `${text} ${NEXT_STEP}`.trim() : text };
}
