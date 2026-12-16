/** Browser code of the «Возвраты и обмены» block (owner, 2026-12-16), from the service manager's sheet. Uses the page script's helpers. */
export const RETURN_RENDERERS = String.raw`
  function renderReturns(r) {
    var box = card('Возвраты и обмены — последние 7 дней', true, r && r.window ? 'с ' + day(r.window[0]) + ' по ' + day(r.window[1]) + ' по дате обращения; таблица сервис-менеджера «Сервісне звернення»; сумма — по стоимости покупки; % — отказы и возвраты к заказам из «Статистики»' : '');
    if (failed(box, r)) return;
    var now = r.this_week; var before = r.last_week;
    var tiles = el('div', { class: 'tiles' });
    tile(tiles, 'Отказы', fmt(now.refusals), delta(now.refusals, before.refusals, false, true));
    tile(tiles, 'Возвраты', fmt(now.returns), delta(now.returns, before.returns, false, true));
    tile(tiles, 'Обмены', fmt(now.exchanges), delta(now.exchanges, before.exchanges, false, true));
    tile(tiles, 'Сумма отказов и возвратов', fmt(now.lost_sum) + ' грн', delta(now.lost_sum, before.lost_sum, false, true));
    tile(tiles, 'Отказы и возвраты от заказов', now.lost_rate === null ? '—' : pct(now.lost_rate), delta(now.lost_rate, before.lost_rate, true, true));
    box.appendChild(tiles);
    var labels = r.weeks.map(function (w) { return day(w.from) + '–' + day(w.to); });
    chart(card('Отказы, возвраты и обмены по неделям', true, '8 недель, по дате обращения'), 'bar', labels, [
      { label: 'Отказы', color: SERIES[0], data: r.weeks.map(function (w) { return w.refusals; }) },
      { label: 'Возвраты', color: SERIES[1], data: r.weeks.map(function (w) { return w.returns; }) },
      { label: 'Обмены', color: SERIES[2], data: r.weeks.map(function (w) { return w.exchanges; }) },
    ]);
    var longNote = 'за 4 недели: ' + day(r.long_window[0]) + '–' + day(r.long_window[1]);
    table(card('Причины', false, longNote + '; группы по словам из причины, которую пишет сервис-менеджер'), ['Причина', 'Обращений', 'Доля'], r.reasons.map(function (x) { return [x.group, fmt(x.count), r.total_long ? Math.round(x.count / r.total_long * 100) + '%' : '—']; }));
    table(card('Модели, которые возвращают', false, longNote + '; модели с 2 и более обращениями'), ['Модель', 'Отказы и возвраты', 'Обмены', 'Главная причина'], r.models.map(function (x) { return [x.model, fmt(x.lost), fmt(x.exchanges), x.reason]; }));
    table(card('По менеджерам', true, longNote + '; менеджер, который продал'), ['Менеджер', 'Отказы', 'Возвраты', 'Обмены', 'Сумма отказов и возвратов'], r.managers.map(function (x) { return [x.manager, fmt(x.refusals), fmt(x.returns), fmt(x.exchanges), fmt(x.lost_sum) + ' грн']; }));
  }
`;
