import type { JuniorReply } from '../claude/junior-reply-shared';

const ABROAD = /за\s?кордон|закордон|за\s?границ|заграниц|європ|европ|польщ|польш|німеч|герман|чех[іи]|італі|итали|іспан|испан|франц|англі|англи|британ|ірланд|ирланд|австрі|австри|швейцар|нідерланд|нидерланд|голланд|бельг|португал|румун|молдов|словач|словак|угорщ|венгр|болгар|литв|латв|естон|эстон|швец|норвег|фінлянд|финлянд|дані[юяї]|данию|канад|америк|сша|ізраїл|израил|туреччин|турци/i;
const DELIVERY_COST = /(уточню|дізнаюсь|порахую|підкажу)[^.!?\n]*(доставк|вартіст)|(вартість|вартості|термін)[^.!?\n]*доставк|в яку країну/i;
const ADDRESS_ASKED = /точн[ауоі]+\s+адрес/i;
const ASK_ADDRESS = 'Так, відправляємо за кордон по повній передплаті за сумку й доставку 🌸 Напишіть, будь ласка, точну адресу для відправки: країна, місто, вулиця, будинок та індекс — і я порахую для Вас вартість доставки 💗';

/**
 * The cost of delivery abroad depends on the address, so it is asked before a manager is called to work the cost out
 * (owner, 2026-12-28). Asked once: whatever she answers next goes to the manager.
 */
export function askForeignAddress(params: { reply: JuniorReply; clientText: string; lastClientText: string; shopTexts: string[] }): JuniorReply {
  const { reply } = params;
  if (!ABROAD.test(params.clientText) || params.shopTexts.some((text) => ADDRESS_ASKED.test(text))) return reply;
  if (ADDRESS_ASKED.test(reply.text)) return { ...reply, handoff: 'none', handoffReason: '' };
  const asksAbroad = ABROAD.test(params.lastClientText) || /доставк|достав|відправ|отправ/i.test(params.lastClientText);
  if (!asksAbroad || !DELIVERY_COST.test(reply.text)) return reply;
  return { ...reply, text: ASK_ADDRESS, handoff: 'none', handoffReason: '' };
}
