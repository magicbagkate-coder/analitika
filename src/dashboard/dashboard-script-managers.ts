/**
 * Browser code of the «Смены» block, in the shape of the owner's weekly shift report (2026-12-15): per manager for the
 * week Tue–Mon — shifts, average leads and orders per shift, orders, average conversion, upsells, average check, sum —
 * each with the change against the week before; and the revenue and conversion charts drawn in the sales block. Uses the page script's helpers.
 */
export const SHIFT_RENDERERS = String.raw`
  var CHART_DAYS = 7;
  function weekStart(iso) {
    var date = new Date(iso + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 5) % 7));
    return date.toISOString().slice(0, 10);
  }
  function shiftStats(list) {
    var sum = function (key) { return list.reduce(function (t, s) { return t + (s[key] || 0); }, 0); };
    var mean = function (key) { var known = list.filter(function (s) { return s[key] !== null; }); return known.length ? known.reduce(function (t, s) { return t + s[key]; }, 0) / known.length : null; };
    var revenue = sum('revenue'); var orders = sum('orders');
    return { shifts: list.length, leads: mean('leads'), perShift: mean('orders'), orders: orders, conversion: mean('conversion'), upsells: sum('upsells'), check: orders ? revenue / orders : null, revenue: revenue };
  }
  function withChange(now, before, format, unit) {
    if (now === null) return '—';
    if (before === null || before === undefined) return format(now);
    var diff = Math.round((now - before) * 10) / 10;
    return format(now) + (diff === 0 ? ' (так же)' : ' (' + (diff > 0 ? '▲ +' : '▼ ') + format(diff).replace('-', '') + (unit || '') + ')');
  }
  // Right under the «Лиды и продажи» figures (owner, 2026-12-23), so the two charts stay there however the blocks are arranged.
  function renderShiftCharts(list) {
    if (!list || list.error || !list.length) return;
    var dates = list.map(function (s) { return s.date; }).filter(function (d, i, all) { return all.indexOf(d) === i; }).sort().slice(-CHART_DAYS);
    var recent = list.filter(function (s) { return dates.indexOf(s.date) >= 0; });
    var everyone = list.map(function (s) { return s.manager; }).filter(function (m, i, all) { return all.indexOf(m) === i; }).sort();
    var charted = everyone.filter(function (m) { return recent.some(function (s) { return s.manager === m; }); });
    var perManager = function (key) { return charted.slice(0, 8).map(function (m) { return { label: m, color: SERIES[everyone.indexOf(m) % SERIES.length], data: dates.map(function (d) { var hit = recent.filter(function (s) { return s.manager === m && s.date === d; })[0]; return hit ? hit[key] : null; }) }; }); };
    var chartNote = 'последние ' + CHART_DAYS + ' дней со сменами; каждый менеджер своим цветом';
    chart(card('Выручка смены по дням, грн', false, chartNote), 'bar', dates.map(day), perManager('revenue'));
    chart(card('Конверсия смены по дням, %', false, chartNote), 'bar', dates.map(day), perManager('conversion'), '%');
  }
  function renderShifts(list) {
    var box = card('Смены — неделя по менеджерам', true, 'со скринов смен, которые присылаются боту @MagicBag_analis_bot; неделя вт–пн; в скобках — к прошлой неделе');
    if (failed(box, list)) return;
    if (!list.length) { box.appendChild(el('div', { class: 'muted' }, 'пока нет скринов по сменам')); return; }
    var latest = list[list.length - 1].date;
    var current = weekStart(latest);
    var previousDate = new Date(current + 'T00:00:00Z'); previousDate.setUTCDate(previousDate.getUTCDate() - 7);
    var previous = previousDate.toISOString().slice(0, 10);
    var inWeek = function (start) { return list.filter(function (s) { return weekStart(s.date) === start; }); };
    var thisWeek = inWeek(current); var lastWeek = inWeek(previous);
    var managers = thisWeek.map(function (s) { return s.manager; }).filter(function (m, i, all) { return all.indexOf(m) === i; });
    var whole = function (n) { return fmt(Math.round(n)); };
    var tenth = function (n) { return String(Math.round(n * 10) / 10).replace('.', ','); };
    var uah = function (n) { return fmt(Math.round(n)) + ' грн'; };
    var rows = managers.map(function (m) {
      var now = shiftStats(thisWeek.filter(function (s) { return s.manager === m; }));
      var mine = lastWeek.filter(function (s) { return s.manager === m; });
      var before = mine.length ? shiftStats(mine) : {};
      return [m, withChange(now.shifts, before.shifts, whole), withChange(now.leads, before.leads, whole), withChange(now.perShift, before.perShift, whole), withChange(now.orders, before.orders, whole), withChange(now.conversion, before.conversion, tenth, ' п.п.'), withChange(now.upsells, before.upsells, whole), withChange(now.check, before.check, uah), withChange(now.revenue, before.revenue, uah), now.revenue];
    }).sort(function (a, b) { return b[9] - a[9]; }).map(function (row) { return row.slice(0, 9); });
    var end = new Date(current + 'T00:00:00Z'); end.setUTCDate(end.getUTCDate() + 6);
    box.appendChild(el('div', { class: 'muted' }, 'Неделя ' + day(current) + '–' + day(end.toISOString().slice(0, 10)) + (lastWeek.length ? '' : '; сравнение появится, когда будут скрины за прошлую неделю')));
    table(box, ['Менеджер', 'Смен', 'Ср. лидов', 'Ср. заказов', 'Заказов', 'Ср. конверсия, %', 'Допродаж', 'Средний чек', 'Сумма заказов'], rows);
    var daily = card('Смены по дням', true);
    table(daily, ['Дата', 'Смена', 'Менеджер', 'Лидов', 'Заказов', 'Конверсия', 'Допродаж', 'Средний чек', 'Выручка'], list.slice().reverse().map(function (s) { return [day(s.date), s.shift, s.manager, fmt(s.leads), fmt(s.orders), pct(s.conversion), fmt(s.upsells), s.avgCheck === null ? '—' : uah(s.avgCheck), s.revenue === null ? '—' : uah(s.revenue)]; }));
  }
`;
