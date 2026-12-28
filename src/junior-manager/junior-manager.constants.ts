/** The agent's clock (owner, 2026-12-10: «надо быстро»): a cheap look every 8 s, only changed chats are read. */
export const JUNIOR_TICK_MS = 8 * 1000;
/** How often the chats already known are checked for one whose waiting time is over; asks Sitniks nothing. */
export const JUNIOR_DUE_CHECK_MS = 1000;
/** Chats handled at the same time (owner, 2026-12-28: 30-100 dialogs at once); Sitniks' limit is kept by the lane's own queue, not by this number. */
export const MAX_CHATS_IN_FLIGHT = 40;
/** The whole list of a status is read this often (a tag taken off wakes a chat without a message); between that only chats with new messages are asked for. */
export const FULL_LIST_EVERY_MS = 3 * 60 * 1000;
/** Each quick look reaches back past the previous one, so a message that Sitniks lists late is not missed. */
export const QUICK_LIST_OVERLAP_MS = 60 * 1000;
/** A message this recent comes from a client who is waiting now: such chats go before the older ones, which after a restart are mostly quiet. */
export const WAITING_NOW_MS = 15 * 60 * 1000;
/** A client often writes two or three messages in a row: answer only after she has been quiet this long. */
export const CLIENT_QUIET_MS = 25 * 1000;
/** Her request is already clear (a question, a photo with words): no need to wait that long (2026-12-28). */
export const CLEAR_REQUEST_QUIET_MS = 11 * 1000;
/** Meta lets the shop write only within 24 hours of the client's last message; older chats are left alone. */
export const ANSWER_WINDOW_MS = 21 * 60 * 60 * 1000;
export const MESSAGES_TO_READ = 40;
export const CHAT_PAGE_SIZE = 50;
/** Between two messages to one client: they must arrive in order, and Sitniks needs a breath per attachment. */
export const SEND_GAP_MS = 3000;
export const MAX_PHOTOS_PER_REPLY = 4;

/** The agent is always Alina (owner, 2026-12-10); the greeting text is the shop's own (owner, 2026-12-08). */
export const AGENT_NAME = 'Аліна';
export const GREETING_TEXT = '❤️🌺Вітаю\nМене звати Аліна\nЯ менеджер компанії Magicbagukraine\nБуду рада допомогти Вам🥰';
/** Marks a chat the agent has already greeted: the greeting goes out once per chat. */
export const GREETING_MARKER = 'Мене звати Аліна';
/** Sent at once when the client shows a photo, before the minute it takes to recognise the bag. */
export const LOOKING_TEXT = 'Хвилинку, дивлюсь для Вас 🌸';
/** A greeting older than this belongs to an earlier conversation: a client who comes back is greeted again (JUNIOR_GREETING_FRESH_MINUTES overrides). */
export const GREETING_FRESH_MINUTES = 12 * 60;
/** The 6-second video card of a manager, sent right after the greeting (owner, 2026-12-08). */
/** The Drive file of the video card: sent as a compressed copy from our server, because the original takes Sitniks 15-20 s to fetch and a 504 made it arrive twice (2026-12-11). */
export const VIDEO_CARD_FILE_ID = '1ZmgYETqvfRaN6YjbliCybeF4QDpwGAaW';
export const VIDEO_CARD_URL = 'https://drive.usercontent.google.com/download?id=1ZmgYETqvfRaN6YjbliCybeF4QDpwGAaW&export=download&name=video-vizytka.mp4';

/** The shop's order form, verbatim (owner, 2026-12-09). */
export const ORDER_FORM_FIELDS = [
  '💙💛 Для оформлення замовлення, будь ласка, вкажіть наступні дані: ',
  '',
  '📌 ПІБ отримувача ',
  '📌номер телефону',
  '📌місто',
  '📌номер відділення нової пошти',
  '📌дата вашого народження (щоб ми мали змогу Вас привітати🥰)',
].join('\n');
export const PAYMENT_CHOICE_TEXT = [
  'А також оберіть спосіб оплати:',
  '1. Переказ на рахунок 💳',
  '2. При отриманні на пошті (накладний платіж). Передоплата 200 грн.',
].join('\n');
/** Instead of the choice, when she has already said how she pays: the form once asked it again (owner's test, 2026-12-28). */
export const PAYMENT_FULL_TEXT = 'Оплата: повна передплата на рахунок ФОП 💳';
export const PAYMENT_ON_DELIVERY_TEXT = 'Оплата: при отриманні на пошті (накладний платіж). Передоплата 200 грн.';
/** Said once the client has filled in the form; the senior manager then sends the requisites (owner, 2026-12-09). */
export const ORDER_ACK_TEXT = 'Дякую, все отримала🥰 Зараз я оформлю Ваше замовлення і надішлю реквізити для передплати💗';

/** Tags that stop the agent in a chat: an order for the senior manager, or a question it must not answer itself. */
export const ORDER_TAG = 'заказ';
export const NEEDS_MANAGER_TAG = 'Аліна: потрібен менеджер';

/** The owner's own notes chat with the shop account sits in the test status (2026-12-09): never answered. */
export const SKIPPED_CHAT_IDS = ['6937f28f0e8fc341166405e8'];
