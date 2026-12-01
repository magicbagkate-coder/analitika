// Sent instead of a message whose bag details the dialog does not prove: no detail at all, only general praise.
const PLAIN_MESSAGE_ONE = 'Знайшла для Вас чудовий відеоогляд цієї моделі 🤍 Вона дуже стильна та елегантна. Чи хотіли б Ви обрати її для себе? Якщо так, допоможу з оформленням замовлення';
const PLAIN_MESSAGE_MANY = 'Знайшла для Вас кілька чудових варіантів — відправляю відеоогляди 🤍 Які ж вони стильні! Який варіант Вам сподобався найбільше? Допоможу з оформленням замовлення';
// No video goes out (owner's button "touch without video", 2026-12-01): a plain reminder, no word about a video.
const PLAIN_MESSAGE_NONE = 'Хотіла нагадати про себе 🤍 Чи вдалося Вам визначитися з вибором? Якщо виникнуть запитання — я на зв\x27язку, з радістю допоможу з оформленням замовлення';

/** Added to the writer's prompt when no video goes out: the opening about a video must not appear. */
export const TEXT_ONLY_RULE =
  'ВІДЕО НЕ НАДСИЛАЄТЬСЯ (власниця, 2026-12-01): це лише текстове нагадування про себе, воно йде БЕЗ відео. Ігноруй усе нижче про "Знайшла для Вас ' +
  'відеоогляд" і про відео: НЕ починай з цих слів і НЕ згадуй відео чи відеоогляд. Напиши загальне тепле нагадування і ОДНЕ м\x27яке запитання за змістом ' +
  'переписки: чи вдалося Вам визначитися з вибором чи з моделлю, чи залишилися запитання, чи ще думаєте (клієнтка сказала "подумаю" — спитай, чи вдалося ' +
  'визначитися). Можна почати так: "Хотіла нагадати про себе 🤍". Без деталей, яких немає в переписці.';

/** The message that goes out when the written one cannot be trusted. */
export function plainMessage(videoCount: number): string {
  if (videoCount === 0) return PLAIN_MESSAGE_NONE;
  return videoCount > 1 ? PLAIN_MESSAGE_MANY : PLAIN_MESSAGE_ONE;
}
