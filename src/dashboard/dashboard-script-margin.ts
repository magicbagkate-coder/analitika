/** Browser code of the «Продажи, себестоимость и маржа из 1С» block (2026-12-21). Uses the page script's helpers. */
export const MARGIN_RENDERERS = String.raw`
  function renderMargin(m) {
    var uah = function (n) { return fmt(n) + ' грн'; };
    var note = m && m.window ? 'с ' + day(m.window[0]) + ' по ' + day(m.window[1]) + ', все склады 1С; себестоимость — цена из последней приходной накладной до продажи; возврат вычитается в день возврата' : '';
    var box = card('Продажи, себестоимость и маржа из 1С — последние 7 дней', true, note);
    if (failed(box, m)) return;
    var now = m.this_week; var before = m.last_week;
    var tiles = el('div', { class: 'tiles' });
    tile(tiles, 'Продажи', uah(now.revenue), delta(now.revenue, before.revenue, false));
    tile(tiles, 'Возвраты', uah(now.returns), delta(now.returns, before.returns, false, true));
    tile(tiles, 'Продажи минус возвраты', uah(now.net), delta(now.net, before.net, false));
    tile(tiles, 'Себестоимость', uah(now.cost), delta(now.cost, before.cost, false, true));
    tile(tiles, 'Маржа', uah(now.margin), delta(now.margin, before.margin, false));
    tile(tiles, 'Маржа, %', pct(now.margin_pct), delta(now.margin_pct, before.margin_pct, true));
    box.appendChild(tiles);
    if (now.no_cost_sum > 0) box.appendChild(el('div', { class: 'muted' }, 'Нет в приходных накладных: ' + uah(now.no_cost_sum) + ' — в продажах учтено, в марже нет.'));
    var labels = m.days.map(function (d) { return day(d.date); });
    chart(card('Продажи минус возвраты и маржа по дням', false, '14 дней, грн'), 'bar', labels, [
      { label: 'Продажи минус возвраты', color: SERIES[0], data: m.days.map(function (d) { return d.net; }) },
      { label: 'Маржа', color: SERIES[1], data: m.days.map(function (d) { return d.margin; }) },
    ]);
    chart(card('Маржа по дням, %', false, '14 дней'), 'line', labels, [{ label: 'Маржа', color: SERIES[2], data: m.days.map(function (d) { return d.margin_pct; }) }], '%');
    table(card('По складам — последние 7 дней', true), ['Склад', 'Продажи', 'Возвраты', 'Продажи минус возвраты', 'Себестоимость', 'Маржа', 'Маржа, %'],
      m.warehouses.map(function (w) { return [w.warehouse, uah(w.revenue), uah(w.returns), uah(w.net), uah(w.cost), uah(w.margin), pct(w.margin_pct)]; }));
  }
`;
