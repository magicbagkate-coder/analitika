import { findSimilarReplies } from './similar-replies';

describe('findSimilarReplies', () => {
  const exchanges = [
    { situation: 'payment_methods', client: 'а є оплата при отриманні?', manager: 'Так, звісно💗 Передплата 200 грн', fromOrder: true },
    { situation: 'too_expensive', client: 'дорого для мене', manager: 'Розумію Вас🙏 На який бюджет орієнтуєтесь?', fromOrder: true },
    { situation: 'promo_discount', client: 'а оплата при отриманні можлива?', manager: 'Можу дати знижку 10%', fromOrder: true },
    { situation: 'thinking_later', client: 'подумаю', manager: 'Підкажіть, будь ласка, можемо закріпити її за Вами, відкладемо?', fromOrder: true },
  ];

  it('finds the exchange about the same question, whatever the word endings', () => {
    const found = findSimilarReplies({ exchanges, clientText: 'Гарна, а при отриманні оплата є?', limit: 3 });
    expect(found[0].manager).toBe('Так, звісно💗 Передплата 200 грн');
  });

  it('never offers an answer that breaks the rules (a discount or a hold)', () => {
    const found = findSimilarReplies({ exchanges, clientText: 'оплата при отриманні можлива? подумаю', limit: 5 });
    expect(found.map((item) => item.situation)).not.toContain('promo_discount');
    expect(found.map((item) => item.situation)).not.toContain('thinking_later');
  });

  it('drops the old answers that there is no gift wrapping', () => {
    const gift = [{ situation: 'gift', client: 'А ви подарункові упакування робите?', manager: 'Подарункового пакування, на жаль, не передбачено. Ми пакуємо у мішечок та коробку', fromOrder: true }];
    expect(findSimilarReplies({ exchanges: gift, clientText: 'подарункові упакування робите?', limit: 3 })).toEqual([]);
  });

  it("does not show an answer about another client's country unless she names it", () => {
    const abroad = [
      { situation: 'delivery', client: 'а доставка за кордон можлива?', manager: 'Так, у Німеччину відправляємо по передоплаті', fromOrder: true },
      { situation: 'delivery', client: 'доставка за кордон є?', manager: 'Так, відправляємо по повній передоплаті. Італійська шкіра', fromOrder: true },
    ];
    const general = findSimilarReplies({ exchanges: abroad, clientText: 'Доставка за кордон є?', limit: 5 });
    expect(general.map((item) => item.manager)).toEqual(['Так, відправляємо по повній передоплаті. Італійська шкіра']);
    const named = findSimilarReplies({ exchanges: abroad, clientText: 'Доставка за кордон є? У Німеччину', limit: 5 });
    expect(named).toHaveLength(2);
  });
});
