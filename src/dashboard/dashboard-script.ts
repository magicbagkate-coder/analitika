import { LAYOUT_RENDERERS } from './dashboard-script-layout';
import { PERIOD_RENDERERS } from './dashboard-script-periods';
import { PRODUCT_RENDERERS } from './dashboard-script-products';
import { SHIFT_RENDERERS } from './dashboard-script-managers';
import { MARKETING_RENDERERS } from './dashboard-script-marketing';
import { MARGIN_RENDERERS } from './dashboard-script-margin';
import { PACE_RENDERERS } from './dashboard-script-pace';
import { RETURN_RENDERERS } from './dashboard-script-returns';
import { SOCIAL_RENDERERS } from './dashboard-script-socials';

/** The page's browser code, served as /dashboard/app.js (no inline script: the CSP allows only our own files). */
export const DASHBOARD_SCRIPT = String.raw`
(function () {
  var main = document.getElementById('main');
  var css = getComputedStyle(document.documentElement);
  var color = function (name) { return css.getPropertyValue(name).trim(); };
  var charts = [];
  var lastData = null;
  var activeTab = 'Главная';
  // A shared page may leave out some cards of a block: the server names them in "hide".
  var hidden = function (part) { return (lastData.hide || []).indexOf(part) >= 0; };
  var SERIES = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6', '--s7', '--s8'];
  var fmt = function (n) { return n === null || n === undefined ? '—' : Number(n).toLocaleString('ru-RU'); };
  var pct = function (n) { return n === null || n === undefined ? '—' : String(n).replace('.', ',') + '%'; };
  var day = function (iso) { return iso ? iso.slice(8, 10) + '.' + iso.slice(5, 7) : ''; };

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function card(title, wide, note) {
    var box = el('section', { class: wide ? 'card wide' : 'card' });
    box.appendChild(el('h2', {}, title));
    if (note) box.appendChild(el('div', { class: 'muted' }, note));
    main.appendChild(box);
    return box;
  }
  function failed(box, block) {
    if (!block || !block.error) return false;
    box.appendChild(el('div', { class: 'muted' }, 'Нет данных сейчас — попробуйте обновить позже.'));
    return true;
  }
  function table(box, head, rows) {
    var t = el('table');
    var tr = el('tr');
    head.forEach(function (h) { tr.appendChild(el('th', {}, h)); });
    t.appendChild(tr);
    rows.forEach(function (row) {
      var line = el('tr');
      row.forEach(function (cell) { var box = el('td', {}, cell instanceof Node ? undefined : cell); if (cell instanceof Node) box.appendChild(cell); line.appendChild(box); });
      t.appendChild(line);
    });
    if (rows.length === 0) { var empty = el('tr'); empty.appendChild(el('td', { colspan: head.length }, 'пока пусто')); t.appendChild(empty); }
    box.appendChild(t);
  }
  // Chart.js thins the date labels from the left, so the last day often lost its label and the chart looked days behind:
  // every n-th label is counted from the right instead, n by the chart's width.
  function tickFromEnd(value, index, ticks) {
    var step = Math.max(1, Math.ceil((ticks.length * 44) / Math.max(this.chart.width, 1)));
    return (ticks.length - 1 - index) % step === 0 ? this.getLabelForValue(value) : null;
  }
  function chart(box, type, labels, series, unit) {
    var wrap = el('div', { class: 'chart' });
    var canvas = el('canvas', { role: 'img', 'aria-label': series.map(function (s) { return s.label; }).join(', ') });
    wrap.appendChild(canvas);
    box.appendChild(wrap);
    charts.push(new Chart(canvas, {
      type: type,
      data: { labels: labels, datasets: series.map(function (s) {
        return { label: s.label, data: s.data, borderColor: color(s.color), backgroundColor: color(s.color), borderWidth: 2, borderDash: s.dash || [], pointRadius: s.dash ? 0 : 3, pointHoverRadius: 5, borderRadius: 4, maxBarThickness: 28, tension: 0.25 };
      }) },
      options: {
        maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: series.length > 1, labels: { color: color('--ink'), boxWidth: 12 } },
          tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + (unit === '%' ? pct(c.parsed.y) : fmt(c.parsed.y)); } } } },
        scales: { x: { ticks: { color: color('--ink2'), autoSkip: false, maxRotation: 0, callback: tickFromEnd }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { color: color('--ink2') }, grid: { color: color('--line') } } }
      }
    }));
  }
${PERIOD_RENDERERS}
${MARKETING_RENDERERS}
${SOCIAL_RENDERERS}
${RETURN_RENDERERS}
${PACE_RENDERERS}
${MARGIN_RENDERERS}
${SHIFT_RENDERERS}
${PRODUCT_RENDERERS}
  function renderSales(s, shifts) {
    var box = card('Лиды и продажи — по сменам, за день и с начала месяца', true, 'по таблице «Статистика»; день в ней считается отдельно, поэтому он не равен сумме двух смен');
    if (failed(box, s)) { renderShiftCharts(shifts); return; }
    periodTiles(box, s, [
      { label: 'Лиды (все)', key: 'leads' },
      { label: 'Целевые лиды', key: 'target' },
      { label: 'Заказы', key: 'sold' },
      { label: 'Конверсия из целевых', key: 'conversion', format: pct, points: true },
    ], SHIFT_PARTS);
    renderShiftCharts(shifts);
    var series = function (days, label, key, color) { return { label: label, data: days.map(function (d) { return d[key]; }), color: color }; };
    // The shifts keep their colours in every chart: the first is green, the second violet.
    var shiftSeries = function (days, suffix, note) { return [series(days, 'Первая смена' + (note || ''), 'shift_1' + suffix, '--s3'), series(days, 'Вторая смена' + (note || ''), 'shift_2' + suffix, '--s7')]; };
    var leadLines = function (days) { return [series(days, 'Все лиды', 'leads', '--s1'), series(days, 'Целевые', 'target', '--s2')].concat(shiftSeries(days, '_target', ' (целевые)')); };
    var labels = s.days.map(function (d) { return day(d.date); });
    var note = daysNote(s.days);
    chart(card('Лиды по дням', false, note), 'line', labels, leadLines(s.days));
    (s.by_source_days || []).forEach(function (src) {
      chart(card('Лиды по дням — ' + src.source, false, note), 'line', labels, leadLines(src.days));
    });
    if (!hidden('orders_by_day')) {
      chart(card('Заказы по дням', false, note), 'line', labels, [series(s.days, 'За день', 'sold', '--s1')].concat(shiftSeries(s.days, '_sold')));
      chart(card('Конверсия по дням', false, 'заказы / целевые лиды, %; ' + note), 'line', labels, [series(s.days, 'За день', 'conversion', '--s1')].concat(shiftSeries(s.days, '_conversion')), '%');
    }
    var sources = function (rows) { return rows.map(function (r) { return [r.source, fmt(r.leads), fmt(r.target), fmt(r.orders), pct(r.conversion)]; }); };
    var head = ['Источник', 'Лиды', 'Целевые', 'Заказы', 'Конверсия'];
    table(card('Источники — первая смена', false, span(s.windows.day)), head, sources(s.by_source.shift_1));
    table(card('Источники — вторая смена', false, span(s.windows.day)), head, sources(s.by_source.shift_2));
    table(card('Источники — за день', false, span(s.windows.day)), head, sources(s.by_source.day));
    if (!hidden('sources_month')) table(card('Источники — с начала месяца', false, span(s.windows.month)), head, sources(s.by_source.month));
  }
  function renderDynamics(d) {
    var box = card('Деньги по менеджерам — месяц', true, d && d.period ? 'на ' + d.period + ' (скрин от ' + d.received + ')' : 'присылайте скрин боту @MagicBag_analis_bot');
    if (failed(box, d)) return;
    var managers = [];
    var values = {};
    d.rows.forEach(function (r) {
      if (!values[r.manager]) { values[r.manager] = []; managers.push(r.manager); }
      values[r.manager].push(r.value);
    });
    var metrics = d.rows.filter(function (r) { return r.manager === managers[0]; }).map(function (r) { return r.metric; });
    table(box, ['Показатель'].concat(managers), metrics.map(function (m, i) { return [m].concat(managers.map(function (name) { return values[name][i] || '—'; })); }));
  }
  function renderManagers(m) {
    var about = '; скорость — среднее время ответа клиенту, ночь с 00:00 до 09:00 не считается, оценка — разбор диалогов «Вибір товару» (1–5)';
    var box = card('Менеджеры — качество за день', true, m && m.windows ? span(m.windows.day) + about : '');
    if (failed(box, m)) return;
    var head = ['Менеджер', 'Ответов', 'Средняя скорость ответа, мин', 'Диалогов оценено', 'Средняя оценка', 'Слабых (≤3)'];
    var rows = function (list) { return list.map(function (r) { return [r.manager, fmt(r.replies), fmt(r.avg_minutes), fmt(r.dialogs), r.avg_score === null ? '—' : String(r.avg_score).replace('.', ','), fmt(r.weak_dialogs)]; }); };
    table(box, head, rows(m.day));
    table(card('Менеджеры — качество с начала месяца', true, span(m.windows.month) + about), head, rows(m.month));
  }
  function renderTouches(t) {
    var box = card('Касания ботом по неделям', true, 'неделя вт–пн; конверсия — от отправленных касаний');
    if (failed(box, t)) return;
    var share = function (part, total) { return pct(total > 0 ? Math.round((part / total) * 1000) / 10 : null); };
    table(box, ['Неделя', 'Отправлено', 'Ответили', 'Конверсия в ответ', 'Заказали', 'Конверсия в заказ'], t.weeks.map(function (w) { return [w.week + (w.status && w.status !== 'итог' ? ' (идёт)' : ''), fmt(w.sent), fmt(w.replied), share(w.replied, w.sent), fmt(w.ordered), share(w.ordered, w.sent)]; }));
  }
  function renderPanel(panel) {
    var box = card(panel.title, panel.chart === 'table', (panel.note ? panel.note + ' · ' : '') + 'обновлено ' + new Date(panel.updatedAt).toLocaleString('ru-RU'));
    if (panel.chart === 'table') {
      table(box, panel.columns, panel.rows.map(function (row) { return row.map(function (cell) { return typeof cell === 'number' ? fmt(cell) : String(cell); }); }));
      return;
    }
    var labels = panel.rows.map(function (row) { return /^\d{4}-\d{2}-\d{2}$/.test(String(row[0])) ? day(String(row[0])) : String(row[0]); });
    chart(box, panel.chart, labels, panel.columns.slice(1, 9).map(function (column, index) {
      return { label: column, color: SERIES[index], data: panel.rows.map(function (row) { var value = Number(String(row[index + 1]).replace(/\s/g, '').replace(',', '.')); return isFinite(value) ? value : null; }) };
    }));
  }
${LAYOUT_RENDERERS}
  function show(data) {
    lastData = data;
    render();
    document.getElementById('updated').textContent = 'Обновлено ' + new Date(data.updated_at).toLocaleString('ru-RU');
  }
  // Inside ChatGPT the data is the get_dashboard result; «Обновить» asks ChatGPT to call the tool again.
  function loadInChatGpt() {
    var output = window.openai.toolOutput;
    if (output && output.sales) show(output);
  }
  function refreshInChatGpt() {
    if (!window.openai.callTool) return;
    document.getElementById('updated').textContent = 'Загружаю…';
    window.openai.callTool('get_dashboard', {}).then(function (result) { if (result && result.structuredContent) show(result.structuredContent); });
  }
  function load() {
    document.getElementById('updated').textContent = 'Загружаю…';
    fetch(main.getAttribute('data-source') || '/dashboard/data', { credentials: 'same-origin' }).then(function (res) {
      if (res.status === 401) { location.reload(); return null; }
      return res.json();
    }).then(function (data) {
      if (!data) return;
      show(data);
    }).catch(function () { document.getElementById('updated').textContent = 'Не удалось загрузить — нажмите «Обновить»'; });
  }
  if (window.openai) {
    document.getElementById('refresh').addEventListener('click', refreshInChatGpt);
    window.addEventListener('openai:set_globals', loadInChatGpt);
    loadInChatGpt();
    return;
  }
  document.getElementById('refresh').addEventListener('click', load);
  load();
  setInterval(load, 10 * 60 * 1000);
})();
`;
