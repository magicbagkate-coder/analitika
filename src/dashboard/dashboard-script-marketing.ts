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
    var box = card('СММ — последние 7 дней', true, s && s.window ? 'с ' + day(s.window[0]) + ' по ' + day(s.window[1]) + '; заказы — таблица «Заказы СММ», рилсы — даты выложенного контента в «анализ по товару»' : '');
    if (failed(box, s)) return;
    var tiles = el('div', { class: 'tiles' });
    tile(tiles, 'Рилсов вышло', fmt(s.reels_this_week), delta(s.reels_this_week, s.reels_last_week, false));
    tile(tiles, 'Заказов от СММ', fmt(s.rows.reduce(function (t, r) { return t + r.this_week; }, 0)), delta(s.rows.reduce(function (t, r) { return t + r.this_week; }, 0), s.rows.reduce(function (t, r) { return t + r.last_week; }, 0), false));
    box.appendChild(tiles);
    table(box, ['СММ', 'Заказов', 'Со ссылкой на рилс', 'Прошлая неделя'], s.rows.map(function (r) { return [r.smm, fmt(r.this_week), fmt(r.with_reels), fmt(r.last_week)]; }));
  }
`;
