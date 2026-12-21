import { isBag } from './is-bag';

describe('isBag', () => {
  it.each([
    'HIMAWARI рюкзак-сумка карм попереду чорний текстиль 1881-05 BLACK',
    'BALINA клатч фігурн хлястик квадр застібк шоколад замш Y2116F COFFEE',
    'MAGIC BAG трап прост мал 2 отд клап на магните хаки кожа',
    'TONY BELLUCCI лод шов попереду двійна ручк шоколад шкіра 01019.286 BROWN',
    'VTTV дор тканина  чорний YS559-3 BLACK',
    'BALINA кісет бахрома по верху шоколад замша  ZLX-1286  COFFEE',
    'TONY BELLUCCI ділова прямокут пітон чорний шкіра 0027.356 BLACK',
  ])('takes «%s» for a bag', (name) => expect(isBag(name)).toBe(true));

  it.each([
    'Рем TONY BELLUCCI TB800-1 BLACK',
    'Парасолька MARIO 1668 автомат чорний',
    'STILLI кросівки замша+сітка GREY/BROWN',
    'Чохол для окулярів на молн чорний',
    'BALISA Кл з карабіном чорна',
    'Валіза WINGS текстиль "3" чорний малий',
    'Подарочний сертификат',
    'Ремінь замок золото бежевий шкіра',
  ])('leaves «%s» out', (name) => expect(isBag(name)).toBe(false));
});
