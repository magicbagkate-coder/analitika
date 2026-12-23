/**
 * Browser code of the «Продажи, себестоимость и маржа из 1С» block (2026-12-21): sales and margin by warehouse, then by day. The
 * tiles with the totals of all warehouses are hidden (owner, 2026-12-23); the figures stay in get_dashboard. Uses the page's helpers.
 */
export const MARGIN_RENDERERS = String.raw`
  function renderMargin(m, sales) {
    if (!m || m.error) { failed(card('Продажи, себестоимость и маржа из 1С', true), m || { error: true }); return; }
    // Hryvnias are named in the note, so the columns fit a laptop without scrolling.
    var rows = function (list) { return list.map(function (w) { return [w.warehouse, fmt(w.revenue), fmt(w.returns), fmt(w.net), fmt(w.cost), fmt(w.margin), pct(w.margin_pct)]; }); };
    var head = ['Склад', 'Продажи', 'Возвраты', 'Продажи минус возвраты', 'Себестоимость', 'Маржа', 'Маржа, %'];
    var about = '; суммы в грн из 1С; себестоимость — цена из последней приходной накладной до продажи; возврат вычитается в день возврата';
    table(card('По складам — за день', true, span(m.windows.day) + about), head, rows(m.warehouses.day));
    var month = card('По складам — с начала месяца', true, span(m.windows.month) + '; суммы в грн');
    table(month, head, rows(m.warehouses.month));
    if (m.month.no_cost_sum > 0) month.appendChild(el('div', { class: 'muted' }, 'Нет в приходных накладных с начала месяца: ' + fmt(m.month.no_cost_sum) + ' грн — в продажах учтено, в марже нет.'));
    renderInstagramPace(m, sales);
    var days = m.instagram_days;
    var labels = days.map(function (d) { return day(d.date); });
    chart(card('Instagram: продажи минус возвраты и маржа по дням', false, 'склад INSTAGRAM, грн; ' + daysNote(days)), 'bar', labels, [
      { label: 'Продажи минус возвраты', color: SERIES[0], data: days.map(function (d) { return d.net; }) },
      { label: 'Маржа', color: SERIES[1], data: days.map(function (d) { return d.margin; }) },
    ]);
    chart(card('Instagram: маржа по дням, %', false, 'склад INSTAGRAM; ' + daysNote(days)), 'line', labels, [{ label: 'Маржа', color: SERIES[2], data: days.map(function (d) { return d.margin_pct; }) }], '%');
  }
`;
