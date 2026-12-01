import { TelegramOwnerBotService } from '../telegram/telegram-owner-bot.service';
import { TelegramService } from '../telegram/telegram.service';
import { FORCE_PREFIX, RETRY_PREFIX, TEXT_ONLY_PREFIX } from './touch-approval.service';
import { formatMissingMedia, type MissingMedia } from './touch-messages';
import type { OwnerButton } from '../telegram/telegram-owner-bot.service';

const MAX_BUTTONS = 25;
const MAX_LABEL_LENGTH = 40;

type MissingMediaReport = { missing: MissingMedia; telegramService: TelegramService; ownerBot: TelegramOwnerBotService };

function buttonRow(params: { label: string; data: string }): OwnerButton[] {
  return [{ label: params.label.slice(0, MAX_LABEL_LENGTH), data: params.data }];
}

function uniqueChats<Chat extends { chatId: string }>(chats: Chat[]): Chat[] {
  return chats.filter((chat, index) => chats.findIndex((other) => other.chatId === chat.chatId) === index);
}

/**
 * The one message about what the bot could not or would not do. Under every client goes a button of its own row:
 * "touch anyway" under a skipped one (owner, 2026-11-26), "added the article" / "added the video" under one that
 * lacked it (owner, 2026-12-01). Without any client to name it is plain text.
 */
export async function sendMissingMediaReport(params: MissingMediaReport): Promise<void> {
  const { missing } = params;
  const text = formatMissingMedia(missing);
  const withoutVideoRow = (chat: { chatId: string; clientName: string }): OwnerButton[] => buttonRow({ label: `Касание без видео: ${chat.clientName}`, data: `${TEXT_ONLY_PREFIX}${chat.chatId}` });
  const rows = [
    ...uniqueChats(missing.noArticle).slice(0, MAX_BUTTONS).flatMap((chat) => [buttonRow({ label: `Добавила артикул: ${chat.clientName}`, data: `${RETRY_PREFIX}${chat.chatId}` }), withoutVideoRow(chat)]),
    ...uniqueChats(missing.noVideo).slice(0, MAX_BUTTONS).flatMap((chat) => [buttonRow({ label: `Добавила видео: ${chat.clientName}`, data: `${RETRY_PREFIX}${chat.chatId}` }), withoutVideoRow(chat)]),
    ...missing.skipped.slice(0, MAX_BUTTONS).map((chat) => buttonRow({ label: `Всё равно коснуться: ${chat.clientName}`, data: `${FORCE_PREFIX}${chat.attemptId}` })),
  ];
  if (rows.length === 0) return params.telegramService.sendOwnerMessage(text);
  await params.ownerBot.sendWithButtons({ text, rows });
}
