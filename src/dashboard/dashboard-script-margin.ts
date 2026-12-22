/** Browser code of the «Продажи, себестоимость и маржа из 1С» block (2026-12-21). Uses the page script's helpers. */
export const MARGIN_RENDERERS = String.raw`
  function renderMargin(m) {
    var uah = function (n) { return fmt(n) + ' грн'; };
    var box = card('Продажи, себестоимость и маржа из 1С — за день и с начала месяца', true, 'все склады 1С; себестоимость — цена из последней приходной накладной до продажи; возврат вычитается в день возврата');
    if (failed(box, m)) return;
    periodTiles(box, m, [
      { label: 'Продажи', key: 'revenue', format: uah },
      { label: 'Возвраты', key: 'returns', format: uah, invert: true },
      { label: 'Продажи минус возвраты', key: 'net', format: uah },
      { label: 'Себестоимость', key: 'cost', format: uah, invert: true },
      { label: 'Маржа', key: 'margin', format: uah },
      { label: 'Маржа, %', key: 'margin_pct', format: pct, points: true },
    ]);
    if (m.month.no_cost_sum > 0) box.appendChild(el('div', { class: 'muted' }, 'Нет в приходных накладных с начала месяца: ' + uah(m.month.no_cost_sum) + ' — в продажах учтено, в марже нет.'));
    var labels = m.days.map(function (d) { return day(d.date); });
    chart(card('Продажи минус возвраты и маржа по дням', false, 'грн; ' + daysNote(m.days)), 'bar', labels, [
      { label: 'Продажи минус возвраты', color: SERIES[0], data: m.days.map(function (d) { return d.net; }) },
      { label: 'Маржа', color: SERIES[1], data: m.days.map(function (d) { return d.margin; }) },
    ]);
    chart(card('Маржа по дням, %', false, daysNote(m.days)), 'line', labels, [{ label: 'Маржа', color: SERIES[2], data: m.days.map(function (d) { return d.margin_pct; }) }], '%');
    var warehouses = function (rows) { return rows.map(function (w) { return [w.warehouse, uah(w.revenue), uah(w.returns), uah(w.net), uah(w.cost), uah(w.margin), pct(w.margin_pct)]; }); };
    var head = ['Склад', 'Продажи', 'Возвраты', 'Продажи минус возвраты', 'Себестоимость', 'Маржа', 'Маржа, %'];
    table(card('По складам — за день', true, span(m.windows.day)), head, warehouses(m.warehouses.day));
    table(card('По складам — с начала месяца', true, span(m.windows.month)), head, warehouses(m.warehouses.month));
  }
`;
