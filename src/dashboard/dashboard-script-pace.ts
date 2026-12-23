/**
 * Browser code of «Instagram: динамика и прогноз» (owner, 2026-12-23: «просчитать нашу динамику, если мы будем так же двигаться»):
 * money from 1С and leads with orders from «Статистика», the month so far carried on at the same pace. Uses the page's helpers.
 */
export const PACE_RENDERERS = String.raw`
  function change(now, before, points) {
    var node = delta(now, before, { points: points });
    node.className = node.className.replace('d ', '');
    return node;
  }
  function paceRows(paces, items) {
    if (!paces) return [];
    return items.map(function (item) {
      var p = paces[item.key]; var show = item.points ? pct : fmt;
      return [item.label, show(p.so_far), show(p.same_days_before), change(p.so_far, p.same_days_before, item.points), item.points ? '—' : fmt(p.per_day), show(p.forecast), show(p.previous_full), change(p.forecast, p.previous_full, item.points)];
    });
  }
  function renderInstagramPace(m, s) {
    var money = m.instagram_pace; var sales = s && !s.error ? s.instagram_pace : null;
    if (!money) return;
    var leadsNote = sales ? '; лиды и заказы — Instagram 1 и 2 по «Статистике», ' + span(s.windows.month) : '';
    var box = card('Instagram: динамика и прогноз на конец месяца', true, 'деньги — склад INSTAGRAM из 1С, ' + span(m.windows.month) + leadsNote + '. Прогноз: если оставшиеся будни и выходные пройдут так же, как в среднем в этом месяце');
    var rows = paceRows(money, [{ label: 'Продажи минус возвраты, грн', key: 'net' }, { label: 'Маржа, грн', key: 'margin' }, { label: 'Маржа, %', key: 'margin_pct', points: true }])
      .concat(paceRows(sales, [{ label: 'Целевые лиды', key: 'target' }, { label: 'Заказы', key: 'orders' }, { label: 'Конверсия из целевых', key: 'conversion', points: true }]));
    table(box, ['Показатель', 'С начала месяца', 'Те же дни прошлого', 'Динамика', 'В среднем за день', 'Прогноз на месяц', 'Весь прошлый месяц', 'Прогноз к прошлому'], rows);
    var line = function (key) { return money.points.map(function (p) { return p[key]; }); };
    chart(card('Instagram: продажи нарастающим итогом и прогноз', true, 'продажи минус возвраты с 1-го числа, грн; по числам месяца'), 'line', money.points.map(function (p) { return String(p.day); }), [
      { label: 'Этот месяц', color: '--s1', data: line('this_month') },
      { label: 'Прогноз', color: '--s1', data: line('forecast'), dash: [6, 5] },
      { label: 'Прошлый месяц', color: '--ink2', data: line('previous_month') },
    ]);
  }
`;
