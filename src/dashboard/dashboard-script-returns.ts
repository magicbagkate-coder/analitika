/** Browser code of the «Возвраты и обмены» block (owner, 2026-12-16), from the service manager's sheet. Uses the page script's helpers. */
export const RETURN_RENDERERS = String.raw`
  function renderReturns(r) {
    var box = card('Возвраты и обмены — за день и с начала месяца', true, 'по дате обращения; таблица сервис-менеджера «Сервісне звернення»; сумма — по стоимости покупки; % — отказы и возвраты к заказам из «Статистики»');
    if (failed(box, r)) return;
    var uah = function (n) { return fmt(n) + ' грн'; };
    periodTiles(box, r, [
      { label: 'Отказы', key: 'refusals', invert: true },
      { label: 'Возвраты', key: 'returns', invert: true },
      { label: 'Обмены', key: 'exchanges', invert: true },
      { label: 'Сумма отказов и возвратов', key: 'lost_sum', format: uah, invert: true },
      { label: 'Отказы и возвраты от заказов', key: 'lost_rate', format: pct, points: true, invert: true },
    ]);
    var labels = r.weeks.map(function (w) { return day(w.from) + '–' + day(w.to); });
    chart(card('Отказы, возвраты и обмены по неделям', true, '8 недель, вт–пн, по дате обращения; последняя — по вчерашний день'), 'bar', labels, [
      { label: 'Отказы', color: SERIES[0], data: r.weeks.map(function (w) { return w.refusals; }) },
      { label: 'Возвраты', color: SERIES[1], data: r.weeks.map(function (w) { return w.returns; }) },
      { label: 'Обмены', color: SERIES[2], data: r.weeks.map(function (w) { return w.exchanges; }) },
    ]);
    var longNote = 'с начала месяца, ' + span(r.windows.month);
    table(card('Причины', false, longNote + '; группы по словам из причины, которую пишет сервис-менеджер'), ['Причина', 'Обращений', 'Доля'], r.reasons.map(function (x) { return [x.group, fmt(x.count), r.total ? Math.round(x.count / r.total * 100) + '%' : '—']; }));
    table(card('Модели, которые возвращают', true, longNote + '; модели с 2 и более обращениями'), ['Модель', 'Отказы и возвраты', 'Обмены', 'Главная причина'], r.models.map(function (x) { return [productCell(x.model, x), fmt(x.lost), fmt(x.exchanges), x.reason]; }));
    if (!hidden('returns_by_manager')) table(card('По менеджерам', true, longNote + '; менеджер, который продал'), ['Менеджер', 'Отказы', 'Возвраты', 'Обмены', 'Сумма отказов и возвратов'], r.managers.map(function (x) { return [x.manager, fmt(x.refusals), fmt(x.returns), fmt(x.exchanges), fmt(x.lost_sum) + ' грн']; }));
  }
`;
