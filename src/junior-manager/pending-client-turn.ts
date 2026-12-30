import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

import { ANSWER_WINDOW_MS, CLEAR_REQUEST_QUIET_MS, CLIENT_QUIET_MS, GREETING_MARKER, LOOKING_TEXT } from './junior-manager.constants';

/** `greeted`: the shop greeted her recently; `helloPending`: she said hello («Добрий день», «Привіт»…) after the shop's last greeting — in the test status that starts a new test conversation. */
export type PendingTurn =
  | { due: true; clientMessages: ChatMessage[]; greeted: boolean; helloPending: boolean }
  | { due: false; reason: 'client-typing'; dueInMs: number; clientMessages: ChatMessage[]; greeted: boolean; helloPending: boolean }
  | { due: false; reason: 'shop-spoke-last' | 'window-closed' | 'empty' };

/**
 * The greeting, the video card and «Хвилинку, дивлюсь» go out before the real answer. They are not an answer: if the answer
 * then fails, the client is still waiting, and a retry must see that (2026-12-10).
 */
/** «Добрий день», «Доброго вечора», «Вітаю», «Привіт», «Здравствуйте»…: JS \b does not work with Cyrillic, hence the explicit word ends. */
const HELLO = /(^|[^а-яіїєґa-z])(добр(ий|ого|ый|ое|ого|ий)\s+(день|дня|вечір|вечора|вечер|ранок|ранку|утро|утра)|вітаю|привіт|привет|здравствуй|здрастуй|здраст|hello|hi)(?=[^а-яіїєґa-z]|$)/i;

/** A question, or a photo with words next to it: what she wants is clear, a long wait only costs her time. */
function isClearRequest(clientMessages: ChatMessage[]): boolean {
  const words = clientMessages.map((message) => (message.text ?? '').trim()).join(' ');
  const hasPhoto = clientMessages.some((message) => message.messageType === 'image');
  return words.includes('?') || (hasPhoto && words.trim().length > 0);
}

/** «))» or a lone emoji after her words adds nothing: it must not start the waiting over (2026-12-28: 29 s of silence). A photo has no words but counts. */
const isBareSmile = (message: ChatMessage): boolean => (message.text ?? '').trim().length > 0 && !/[\p{L}\p{N}?]/u.test(message.text ?? '');

function isInterim(message: ChatMessage): boolean {
  const text = (message.text ?? '').trim();
  return text.includes(GREETING_MARKER) || text === LOOKING_TEXT || (message.messageType === 'video' && text.length === 0);
}

/**
 * «А чорне що є?» came while three bags were still going out: the shop's photo stood after it, and it was never answered (owner's
 * test, 2026-12-30). Her messages newer than the one last answered, newest first; none once a manager has written after them.
 */
function findMissed(params: { conversation: ChatMessage[]; isClient: (message: ChatMessage) => boolean; answeredId?: string }): ChatMessage[] {
  const answeredIndex = params.answeredId ? params.conversation.findIndex((message) => message.id === params.answeredId) : -1;
  if (answeredIndex <= 0) return [];
  const newer = params.conversation.slice(0, answeredIndex);
  const oldest = newer.map(params.isClient).lastIndexOf(true);
  return oldest === -1 || newer.slice(0, oldest).some((message) => Boolean(message.managerName)) ? [] : newer.filter(params.isClient);
}

/**
 * Whether the client is waiting for an answer: her message is the newest real one, she has been quiet for a moment (she
 * often writes in two or three bits), and the Meta window is still open. Returns every message she wrote since the
 * shop's last answer, so no question of hers is skipped (owner, 2026-12-09: «ты проигнорировал вопрос»). While she is still
 * "typing" the turn is returned too, not due: the greeting must not wait for her to finish (owner, 2026-12-11).
 */
export function findPendingTurn(params: { messagesNewestFirst: ChatMessage[]; clientId: string; now: Date; greetingFreshMs: number; /** Her last message Alina has read and answered. */ answeredId?: string }): PendingTurn {
  const { messagesNewestFirst, clientId, now } = params;
  const isClient = (message: ChatMessage): boolean => !message.managerName && message.sentBy === clientId;
  const isAnswer = (message: ChatMessage): boolean => !isClient(message) && !isInterim(message);
  const conversation = messagesNewestFirst.filter((message) => isClient(message) || isAnswer(message));
  const newest = conversation[0];
  if (!newest) return { due: false, reason: 'empty' };
  const missed = findMissed({ conversation, isClient, answeredId: params.answeredId });
  if (!isClient(newest) && missed.length === 0) return { due: false, reason: 'shop-spoke-last' };

  const newestClient = missed[0] ?? newest;
  const age = now.getTime() - Date.parse(newestClient.createdAt);
  if (age > ANSWER_WINDOW_MS) return { due: false, reason: 'window-closed' };

  const firstAnswerIndex = conversation.findIndex(isAnswer);
  const afterAnswer = firstAnswerIndex === -1 ? conversation : conversation.slice(0, firstAnswerIndex);
  const sinceAnswer = missed.length > 0 ? missed : afterAnswer;
  const greetings = messagesNewestFirst.filter((message) => !isClient(message) && (message.text ?? '').includes(GREETING_MARKER));
  const greeted = greetings.some((message) => now.getTime() - Date.parse(message.createdAt) < params.greetingFreshMs);
  const lastGreeting = Math.max(0, ...greetings.map((message) => Date.parse(message.createdAt)));
  const helloPending = sinceAnswer.some((message) => isClient(message) && HELLO.test(message.text ?? '') && Date.parse(message.createdAt) > lastGreeting);
  const turn = { clientMessages: [...sinceAnswer].reverse(), greeted, helloPending };
  const lastWords = sinceAnswer.find((message) => !isBareSmile(message)) ?? newestClient;
  const quietMs = now.getTime() - Date.parse(lastWords.createdAt);
  const dueInMs = (isClearRequest(turn.clientMessages) ? CLEAR_REQUEST_QUIET_MS : CLIENT_QUIET_MS) - quietMs;
  return dueInMs > 0 ? { due: false, reason: 'client-typing', dueInMs, ...turn } : { due: true, ...turn };
}
