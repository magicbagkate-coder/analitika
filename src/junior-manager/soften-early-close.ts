import type { JuniorReply } from '../claude/junior-reply-shared';

/** The client herself says she is buying: «хочу придбати», «беру», «оформлюйте», «як замовити». */
const BUYING = /хочу\s+(її|цю|його|цей|придб|куп|замов|взят|оформ|заказ|приобр)|(^|[^а-яіїєґ])(беру|візьму|возьму|куплю|купую|замовляю|заказываю)(?![а-яіїєґ])|оформ(іть|ить|ляй|люй|ляєм|люєм|ити)|(як|можна|як можна|как|можно)\s+(її\s+|цю\s+|ее\s+|её\s+)?(замовити|придбати|купити|заказать|купить|оформити)|готова\s+(замов|оплат|внести|купити)/i;
/** A question about how to pay is a step to buying too: «Наложеним можна?» (owner, 2026-12-23: «человек уже готов купить, вот здесь можно закрывать»). */
const PAYING = /нал[ао]ж|накладен|накладн|при отриманн|при получен|післяплат|передоплат|предоплат|частинами|частями|реквізит|реквизит|(як|как)\s+(можна\s+|можно\s+)?оплатит/i;
/** The closing question of a reply: «Оформлюємо для Вас синю?», «Бажаєте замовити?». */
const CLOSING_QUESTION = /[^.!?\n\p{Extended_Pictographic}\uFE0F]*(?:оформл|оформит|оформим|оформля|замовити|замовляємо)[^.!?\n]*\?/giu;
const OPEN_QUESTION = 'Як Вам ця модель?';
/** «Кремовий гарний, які умови доставки?» was answered with «Як Вам ця модель?» (owner's test, 2026-12-28). */
const ALREADY_LIKES = /гарн|подоба|нрав|красив|клас(на|ний|но)|супер|чудов/i;
const NEXT_QUESTION = 'Можливо, маєте ще запитання?';

export const saysBuying = (clientText: string): boolean => BUYING.test(clientText) || PAYING.test(clientText);

/**
 * «Оформлюємо?» is only for a client who said she is buying (owner, 2026-12-23: «человек еще ничего не сделал… сразу закрываем, только
 * если человек написал „хочу придбати“»). Otherwise the closing question becomes an open one, whatever the model copied from the examples.
 */
export function softenEarlyClose(params: { reply: JuniorReply; clientText: string; lastClientText?: string }): JuniorReply {
  const { reply, clientText } = params;
  const open = ALREADY_LIKES.test(params.lastClientText ?? '') ? NEXT_QUESTION : OPEN_QUESTION;
  if (reply.sendOrderForm || reply.handoff === 'order' || saysBuying(clientText)) return reply;
  const question = (reply.question ?? '').search(CLOSING_QUESTION) === -1 ? reply.question : open;
  if (reply.text.search(CLOSING_QUESTION) === -1) return question === reply.question ? reply : { ...reply, question };
  const opened = /як вам/i.test(reply.text.replace(CLOSING_QUESTION, ''));
  let replaced = opened;
  const text = reply.text.replace(CLOSING_QUESTION, () => {
    if (replaced) return '';
    replaced = true;
    return ` ${open}`;
  });
  return { ...reply, question, text: text.replace(/ {2,}/g, ' ').trim() };
}
