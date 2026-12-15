/** Browser code of the «Реклама» and «СММ» blocks; pasted into the page script, so it uses its helpers (card, table, chart, delta). */
export const MARKETING_RENDERERS = String.raw`
  var money = function (n) { return n === null || n === undefined ? '—' : Number(n).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' $'; };
  function tile(box, label, value, change) {
    var item = el('div', { class: 'tile' });
    item.appendChild(el('div', { class: 'muted' }, label));
    item.appendChild(el('div', { class: 'v' }, value));
    item.appendChild(change);
    box.appendChild(item);
  }
  function renderAds(a) {
    var box = card('Реклама — последние 7 дней', true, a && a.window ? 'с ' + day(a.window[0]) + ' по ' + day(a.window[1]) + '; отчёты из группы Вали (вкладка «Реклама»), последний день — ' + day(a.last_date) + '; расход = реклама + прочие, Польша отдельно' : '');
    if (failed(box, a)) return;
    var tiles = el('div', { class: 'tiles' });
    tile(tiles, 'Расход', money(a.this_week.spend), delta(a.this_week.spend, a.last_week.spend, false, true));
    tile(tiles, 'Продажи', fmt(a.this_week.sales), delta(a.this_week.sales, a.last_week.sales, false));
    tile(tiles, 'Цена покупателя', money(a.this_week.buyer_cost), delta(a.this_week.buyer_cost, a.last_week.buyer_cost, false, true));
    tile(tiles, 'Целевые лиды', fmt(a.this_week.target), delta(a.this_week.target, a.last_week.target, false));
    box.appendChild(tiles);
    var labels = a.days.map(function (d) { return day(d.date); });
    var perAccount = function (pick) { return (a.accounts || []).map(function (acc, index) { return { label: acc.account + '-й аккаунт', color: SERIES[index], data: a.days.map(function (d) { var hit = d.accounts.filter(function (x) { return x.account === acc.account; })[0]; return hit ? pick(hit) : null; }) }; }); };
    chart(card('Цена покупателя по дням, $', false, 'по аккаунтам'), 'line', labels, perAccount(function (x) { return x.buyer_cost; }));
    chart(card('Расход по дням, $', false, 'реклама + прочие, по аккаунтам'), 'bar', labels, perAccount(function (x) { return x.spend; }));
    table(card('Аккаунты — эта неделя и прошлая'), ['Аккаунт', 'Расход', 'Продажи', 'Цена покупателя', 'Прошлая неделя'], a.accounts.map(function (acc) { return [acc.account + '-й', money(acc.this_week.spend), fmt(acc.this_week.sales), money(acc.this_week.buyer_cost), money(acc.last_week.buyer_cost)]; }));
    var directions = [['Химавари', a.this_week.himawari], ['Сумки', a.this_week.bags], ['Польша (вне бюджета)', a.this_week.poland]];
    table(card('Направления — эта неделя'), ['Направление', 'Реклама', 'Продажи', 'Цена продажи'], directions.map(function (d) { return [d[0], money(d[1].spend), fmt(d[1].sales), d[1].sales > 0 ? money(Math.round(d[1].spend / d[1].sales * 100) / 100) : '—']; }));
  }
  function renderSmm(s) {
    var box = card('СММ — заказы за последние 7 дней', true, s && s.window ? 'с ' + day(s.window[0]) + ' по ' + day(s.window[1]) + '; заказы — таблица «Заказы СММ», рилсы — даты выложенного контента в «анализ по товару»' + (s.compare_from ? '; сравнение с прошлой неделей появится с ' + day(s.compare_from) : '') : '');
    if (failed(box, s)) return;
    var total = function (key) { return s.rows.reduce(function (t, r) { return t + (r[key] || 0); }, 0); };
    var tiles = el('div', { class: 'tiles' });
    tile(tiles, 'Заказов от СММ', fmt(total('this_week')), s.compare_from ? el('div', { class: 'd muted' }, 'первая полная неделя') : delta(total('this_week'), total('last_week'), false));
    tile(tiles, 'Рилсов вышло', fmt(s.reels_this_week), delta(s.reels_this_week, s.reels_last_week, false));
    box.appendChild(tiles);
    var change = function (r) { if (r.last_week === null) return '—'; var d = r.this_week - r.last_week; return d === 0 ? '0' : (d > 0 ? '▲ +' : '▼ ') + d; };
    table(box, ['СММ', 'Заказов', 'Прошлая неделя', 'Изменение'], s.rows.map(function (r) { return [r.smm, fmt(r.this_week), r.last_week === null ? '—' : fmt(r.last_week), change(r)]; }));
    if (!s.weeks || !s.weeks.length) return;
    var labels = s.weeks.map(function (w) { return day(w.from) + '–' + day(w.to); });
    chart(card('Заказы по СММ по неделям', true, 'у каждого рилсмейкера своя линия'), 'line', labels, s.rows.slice(0, 8).map(function (r, index) {
      return { label: r.smm, color: SERIES[index], data: s.weeks.map(function (w) { var hit = w.orders.filter(function (o) { return o.smm === r.smm; })[0]; return hit ? hit.count : 0; }) };
    }));
  }
`;
