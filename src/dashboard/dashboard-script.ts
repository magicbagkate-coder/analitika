import { SHIFT_RENDERERS } from './dashboard-script-managers';
import { MARKETING_RENDERERS } from './dashboard-script-marketing';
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
      row.forEach(function (cell) { line.appendChild(el('td', {}, cell)); });
      t.appendChild(line);
    });
    if (rows.length === 0) { var empty = el('tr'); empty.appendChild(el('td', { colspan: head.length }, 'пока пусто')); t.appendChild(empty); }
    box.appendChild(t);
  }
  function chart(box, type, labels, series, unit) {
    var wrap = el('div', { class: 'chart' });
    var canvas = el('canvas', { role: 'img', 'aria-label': series.map(function (s) { return s.label; }).join(', ') });
    wrap.appendChild(canvas);
    box.appendChild(wrap);
    charts.push(new Chart(canvas, {
      type: type,
      data: { labels: labels, datasets: series.map(function (s) {
        return { label: s.label, data: s.data, borderColor: color(s.color), backgroundColor: color(s.color), borderWidth: 2, pointRadius: 3, pointHoverRadius: 5, borderRadius: 4, maxBarThickness: 28, tension: 0.25 };
      }) },
      options: {
        maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: series.length > 1, labels: { color: color('--ink'), boxWidth: 12 } },
          tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + (unit === '%' ? pct(c.parsed.y) : fmt(c.parsed.y)); } } } },
        scales: { x: { ticks: { color: color('--ink2') }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { color: color('--ink2') }, grid: { color: color('--line') } } }
      }
    }));
  }
  // invert: for costs a rise is bad news, so it is painted red.
  function delta(now, before, isPct, invert) {
    if (now === null || before === null || before === undefined || before === 0) return el('div', { class: 'd muted' }, 'нет сравнения');
    var diff = isPct ? Math.round((now - before) * 10) / 10 : Math.round(((now - before) / before) * 1000) / 10;
    if (diff === 0) return el('div', { class: 'd muted' }, 'так же, как предыдущие 7 дней');
    var text = (diff >= 0 ? '▲ +' : '▼ ') + String(diff).replace('.', ',') + (isPct ? ' п.п.' : '%') + ' к предыдущим 7 дням';
    return el('div', { class: 'd ' + ((diff >= 0) !== Boolean(invert) ? 'up' : 'down') }, text);
  }

${MARKETING_RENDERERS}
${SOCIAL_RENDERERS}
${RETURN_RENDERERS}
${SHIFT_RENDERERS}
  function renderSales(s) {
    var box = card('Лиды и продажи — последние 7 дней', true, s && s.week_from ? 'с ' + day(s.week_from) + ' по ' + day(s.week_to) + ', по таблице «Статистика»' : '');
    if (failed(box, s)) return;
    var tiles = el('div', { class: 'tiles' });
    [['Лиды (все)', 'leads'], ['Целевые лиды', 'target'], ['Заказы', 'sold'], ['Конверсия из целевых', 'conversion']].forEach(function (item) {
      var tile = el('div', { class: 'tile' });
      tile.appendChild(el('div', { class: 'muted' }, item[0]));
      var isPct = item[1] === 'conversion';
      tile.appendChild(el('div', { class: 'v' }, isPct ? pct(s.this_week[item[1]]) : fmt(s.this_week[item[1]])));
      tile.appendChild(delta(s.this_week[item[1]], s.last_week[item[1]], isPct));
      tiles.appendChild(tile);
    });
    box.appendChild(tiles);
    var labels = s.days.map(function (d) { return day(d.date); });
    chart(card('Лиды по дням', false, '14 дней'), 'line', labels, [
      { label: 'Все лиды', data: s.days.map(function (d) { return d.leads; }), color: '--s1' },
      { label: 'Целевые', data: s.days.map(function (d) { return d.target; }), color: '--s2' }]);
    (s.by_source_days || []).forEach(function (src) {
      chart(card('Лиды по дням — ' + src.source, false, '14 дней'), 'line', labels, [
        { label: 'Все лиды', data: src.days.map(function (d) { return d.leads; }), color: '--s1' },
        { label: 'Целевые', data: src.days.map(function (d) { return d.target; }), color: '--s2' }]);
    });
    chart(card('Заказы по дням', false, '14 дней'), 'bar', labels, [{ label: 'Заказы', data: s.days.map(function (d) { return d.sold; }), color: '--s1' }]);
    chart(card('Конверсия по дням', false, 'заказы / целевые лиды, %'), 'line', labels, [{ label: 'Конверсия', data: s.days.map(function (d) { return d.conversion; }), color: '--s3' }], '%');
    table(card('Источники — последние 7 дней'), ['Источник', 'Лиды', 'Целевые', 'Заказы', 'Конверсия'],
      s.by_source.map(function (r) { return [r.source, fmt(r.leads), fmt(r.target), fmt(r.orders), pct(r.conversion)]; }));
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
    var box = card('Менеджеры — качество за неделю', true, m && m.from ? 'с ' + day(m.from) + ' по ' + day(m.to) + '; скорость — медиана ответа клиенту, оценка — разбор диалогов «Вибір товару» (1–5)' : '');
    if (failed(box, m)) return;
    table(box, ['Менеджер', 'Ответов', 'Медиана ответа, мин', 'Диалогов оценено', 'Средняя оценка', 'Слабых (≤3)'],
      m.rows.map(function (r) { return [r.manager, fmt(r.replies), fmt(r.median_minutes), fmt(r.dialogs), r.avg_score === null ? '—' : String(r.avg_score).replace('.', ','), fmt(r.weak_dialogs)]; }));
  }
  function renderTouches(t) {
    var box = card('Касания ботом по неделям', false, 'неделя вт–пн');
    if (failed(box, t)) return;
    table(box, ['Неделя', 'Отправлено', 'Ответили', 'Заказали'], t.weeks.map(function (w) { return [w.week + (w.status && w.status !== 'итог' ? ' (идёт)' : ''), fmt(w.sent), fmt(w.replied), fmt(w.ordered)]; }));
  }
  function renderProducts(p) {
    var note = 'продажи — таблица «анализ по товару», остаток — живой из 1С (склады продаж)';
    var top = card('Топ продаж за 2 недели', false, note);
    if (failed(top, p)) return;
    var row = function (r) { return [r.article, fmt(r.sold_2w), fmt(r.stock), fmt(r.reels)]; };
    table(top, ['Модель', 'Продано', 'Остаток', 'Рилсов'], p.top.map(row));
    table(card('Заканчивается (продаётся, остатка мало)', false, note), ['Модель', 'Продано', 'Остаток', 'Рилсов'], p.ending.map(row));
    table(card('Лежит без продаж 4 недели (остаток ≥5)', false, note + '; только товар, пришедший больше 4 недель назад'), ['Модель', 'Продано 4 нед.', 'Остаток', 'Рилсов'], p.lying.map(function (r) { return [r.article, fmt(r.sold_4w), fmt(r.stock), fmt(r.reels)]; }));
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
  function renderTabs(panels) {
    var nav = document.getElementById('tabs');
    nav.textContent = '';
    var names = ['Главная'];
    panels.forEach(function (panel) { if (names.indexOf(panel.tab) < 0) names.push(panel.tab); });
    if (names.indexOf(activeTab) < 0) activeTab = 'Главная';
    if (names.length === 1) return;
    names.forEach(function (name) {
      var button = el('button', { class: name === activeTab ? 'on' : '' }, name);
      button.addEventListener('click', function () { activeTab = name; render(); });
      nav.appendChild(button);
    });
  }
  function render() {
    var data = lastData;
    charts.forEach(function (c) { c.destroy(); });
    charts = [];
    main.textContent = '';
    var panels = data.panels || [];
    renderTabs(panels);
    if (activeTab !== 'Главная') { panels.filter(function (panel) { return panel.tab === activeTab; }).forEach(renderPanel); return; }
    renderSales(data.sales);
    renderAds(data.ads);
    renderSmm(data.smm);
    renderSocials(data.socials);
    renderReturns(data.returns);
    var screens = data.dynamics || {};
    renderDynamics(screens.error ? screens : screens.money);
    renderShifts(screens.error ? screens : screens.shifts || []);
    renderManagers(data.managers);
    renderTouches(data.touches);
    renderProducts(data.products);
    panels.filter(function (panel) { return panel.tab === 'Главная'; }).forEach(renderPanel);
  }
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
    fetch('/dashboard/data', { credentials: 'same-origin' }).then(function (res) {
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
