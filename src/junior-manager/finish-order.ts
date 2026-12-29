import type { JuniorReply, OrderPayment } from '../claude/junior-reply-shared';

const SENTENCE_BREAK = /(?<=[.!?…\p{Extended_Pictographic}])\s+/u;
/** The form asks for all this right after the text: she once asked for the same data twice in a row (owner's test, 2026-12-28). */
const ASKS_FOR_DATA = /ПІБ|прізвищ|номер\s+телефон|телефон,|відділення\s+(нової|пошти)|анкет|заповн/i;
/** «Беремо для Вас», «Давайте оформимо»: «что это за постановка речи?» (owner, 2026-12-28). One wording of the code stands instead. */
const OWN_OPENING = /беремо|кладемо|оформ(им|лю|ля)|^(чудово|супер|добре|гаразд|прекрасно)[\s!,.\p{Extended_Pictographic}\uFE0F]*$/iu;
const START_ORDER = 'Чудово, оформлюємо замовлення 🌸';
const GO_ON_TO_ORDER = 'Оформлюємо замовлення 🌸';
/** «Оформлюємо замовлення?» — «так» — «Оформлюємо замовлення»: the same words are not said again (owner, 2026-12-29). */
const AGREED = 'Чудово 💗';

const FULL_PAYMENT = /(повн|полн)[а-яіїєґ]*\s+(перед|пред)?о?плат|на\s+(рахунок|сч[её]т)/i;
const ON_DELIVERY = /нал[ао]ж|накладен|накладн|післяплат|при\s+(отриманн|получен)/i;
const NOT_A_CHOICE = /\?|(^|[^а-яіїєґ])(не|без|чи|або|или)(?![а-яіїєґ])/i;

/** How she wants to pay, when she has plainly said it; a question or «не» is not a choice. */
function readPayment(clientText: string): OrderPayment | undefined {
  if (NOT_A_CHOICE.test(clientText)) return undefined;
  const isFull = FULL_PAYMENT.test(clientText);
  const isOnDelivery = ON_DELIVERY.test(clientText);
  if (isFull === isOnDelivery) return undefined;
  return isFull ? 'full' : 'on-delivery';
}

/** The text before the order form: her answer to the client's question stays, the start of the order is always worded the same. */
export function finishOrder(params: { reply: JuniorReply; lastClientText: string; wasOffered?: boolean }): JuniorReply {
  const { reply, lastClientText } = params;
  if (!reply.sendOrderForm) return reply;
  const answer = reply.text.split(SENTENCE_BREAK).filter((sentence) => !ASKS_FOR_DATA.test(sentence) && !OWN_OPENING.test(sentence)).join(' ').trim();
  const start = params.wasOffered ? AGREED : START_ORDER;
  const goOn = params.wasOffered ? '' : GO_ON_TO_ORDER;
  return { ...reply, question: '', text: answer.length > 0 ? `${answer} ${goOn}`.trim() : start, payment: readPayment(lastClientText) };
}
