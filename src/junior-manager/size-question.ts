const SIZE = /розмір|размер|габарит|сантиметр|скільки см|вміст|вміща|влізе|влезе|поміст|помещ/i;
const ASKS = /\?|як(ий|а|і|ого)|как(ой|ая|ие)|скільк|сколько|чи /i;

/** «Останній цікавий, який розмір?», «чи вміститься ноутбук?»: a photo of the open bag answers better than numbers. */
export const asksSize = (clientText: string): boolean => SIZE.test(clientText) && ASKS.test(clientText);
